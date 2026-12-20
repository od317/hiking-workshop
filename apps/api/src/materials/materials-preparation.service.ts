import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AccessoryPrepSourcePool,
  MaterialKind,
  OrderStepStatus,
  OrderStepType,
  Prisma,
  WorkshopLedgerEntryType,
} from '@prisma/client';
import { RecordAccessoryReadyDto } from './dto/record-accessory-ready.dto';
import { CreateAccessoryPrepBatchDto } from './dto/create-accessory-prep-batch.dto';
import { ReceiveAccessoryPrepBatchDto } from './dto/receive-accessory-prep-batch.dto';
import { SetAccessoryPrepStatusDto } from './dto/set-accessory-prep-status.dto';
import { MaterialsCoreService } from './materials-core.service';

const TX_OPTIONS = { maxWait: 5000, timeout: 15000 };

export class MaterialsPreparationService extends MaterialsCoreService {
  protected prepKey(
    orderMaterialId: string,
    accessoryColor: string,
    clothColor?: string | null,
  ) {
    return `${orderMaterialId}\0${accessoryColor.trim().toLowerCase()}\0${(clothColor ?? '').trim().toLowerCase()}`;
  }

  async getOrderAccessoryPrep(orderId: string) {
    const [fabrics, accessories, records, batches] = await Promise.all([
      this.prisma.orderMaterial.findMany({
        where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
        select: {
          breakdowns: { select: { color: true, quantity: true } },
        },
      }),
      this.prisma.orderMaterial.findMany({
        where: {
          orderId,
          kind: {
            in: [MaterialKind.ACCESSORY, MaterialKind.ACCESSORY_ASSEMBLY],
          },
          deletedAt: null,
        },
        select: {
          id: true,
          customName: true,
          customColor: true,
          quantity: true,
          unit: true,
          note: true,
          material: { select: { name: true, unit: true } },
          breakdowns: {
            select: {
              color: true,
              clothColor: true,
              clothColors: true,
              qtyPerPiece: true,
              quantity: true,
              attachment: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.accessoryPrepRecord.findMany({
        where: { orderId, orderMaterial: { deletedAt: null } },
        select: {
          id: true,
          orderMaterialId: true,
          accessoryColor: true,
          clothColor: true,
          quantity: true,
          processName: true,
          sourcePool: true,
          note: true,
          createdAt: true,
          createdBy: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.accessoryPrepBatch.findMany({
        where: { orderId, orderMaterial: { deletedAt: null } },
        select: {
          id: true,
          orderMaterialId: true,
          accessoryColor: true,
          clothColor: true,
          processName: true,
          sourcePool: true,
          sentQty: true,
          ratePerPieceMinor: true,
          note: true,
          createdAt: true,
          workshop: { select: { id: true, name: true } },
          createdBy: { select: { fullName: true } },
          receipts: {
            select: {
              id: true,
              readyQty: true,
              needsFixQty: true,
              note: true,
              createdAt: true,
              createdBy: { select: { fullName: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const piecesByClothColor = new Map<string, number>();
    for (const f of fabrics) {
      for (const b of f.breakdowns) {
        const key = b.color.trim().toLowerCase();
        piecesByClothColor.set(
          key,
          (piecesByClothColor.get(key) ?? 0) + Number(b.quantity),
        );
      }
    }

    type BreakdownAttachment =
      (typeof accessories)[number]['breakdowns'][number]['attachment'];
    type AttachmentWithUrl =
      (NonNullable<BreakdownAttachment> & { url: string }) | null;

    type PrepItemSeed = {
      key: string;
      orderMaterialId: string;
      accessoryName: string;
      unit: string;
      accessoryColor: string;
      clothColor: string | null;
      neededQty: number;
      qtyPerPiece: number | null;
      note: string | null;
      attachment: AttachmentWithUrl;
    };

    const itemMap = new Map<string, PrepItemSeed>();

    for (const om of accessories) {
      const accessoryName = om.material?.name ?? om.customName ?? 'إكسسوار';
      const note = om.note?.trim() || null;

      if (om.breakdowns.length === 0) {
        const accColor = om.customColor?.trim() || 'افتراضي';
        const key = this.prepKey(om.id, accColor, '');
        itemMap.set(key, {
          key,
          orderMaterialId: om.id,
          accessoryName,
          unit: om.unit,
          accessoryColor: accColor,
          clothColor: null,
          neededQty: this.round3(Number(om.quantity)),
          qtyPerPiece: null,
          note,
          attachment: null,
        });
        continue;
      }

      for (const b of om.breakdowns) {
        const accColor = b.color.trim();
        const perPiece = b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null;
        const linkedClothColors = b.clothColors?.length
          ? b.clothColors
          : b.clothColor
            ? [b.clothColor]
            : [];

        if (linkedClothColors.length > 0) {
          for (const cc of linkedClothColors) {
            const cleanCloth = cc.trim();
            if (!cleanCloth) continue;
            const key = this.prepKey(om.id, accColor, cleanCloth);
            const clothPieces =
              piecesByClothColor.get(cleanCloth.toLowerCase()) ?? 0;
            const neededForColor =
              perPiece != null
                ? this.round3(clothPieces * perPiece)
                : this.round3(Number(b.quantity) / linkedClothColors.length);

            const existing = itemMap.get(key);
            if (existing) {
              existing.neededQty = this.round3(
                existing.neededQty + neededForColor,
              );
              if (!existing.attachment && b.attachment) {
                existing.attachment = this.withAttachmentUrl(b.attachment);
              }
            } else {
              itemMap.set(key, {
                key,
                orderMaterialId: om.id,
                accessoryName,
                unit: om.unit,
                accessoryColor: accColor,
                clothColor: cleanCloth,
                neededQty: neededForColor,
                qtyPerPiece: perPiece,
                note,
                attachment: this.withAttachmentUrl(b.attachment),
              });
            }
          }
        } else {
          const key = this.prepKey(om.id, accColor, '');
          const existing = itemMap.get(key);
          const needed = this.round3(Number(b.quantity));
          if (existing) {
            existing.neededQty = this.round3(existing.neededQty + needed);
            if (!existing.attachment && b.attachment) {
              existing.attachment = this.withAttachmentUrl(b.attachment);
            }
          } else {
            itemMap.set(key, {
              key,
              orderMaterialId: om.id,
              accessoryName,
              unit: om.unit,
              accessoryColor: accColor,
              clothColor: null,
              neededQty: needed,
              qtyPerPiece: perPiece,
              note,
              attachment: this.withAttachmentUrl(b.attachment),
            });
          }
        }
      }
    }

    const recordsByKey = new Map<string, typeof records>();
    for (const r of records) {
      const k = this.prepKey(r.orderMaterialId, r.accessoryColor, r.clothColor);
      const bucket = recordsByKey.get(k);
      if (bucket) bucket.push(r);
      else recordsByKey.set(k, [r]);
    }

    const batchesByKey = new Map<string, typeof batches>();
    for (const b of batches) {
      const k = this.prepKey(b.orderMaterialId, b.accessoryColor, b.clothColor);
      const bucket = batchesByKey.get(k);
      if (bucket) bucket.push(b);
      else batchesByKey.set(k, [b]);
    }

    let totalNeeded = 0;
    let totalNotSent = 0;
    let totalInPrep = 0;
    let totalReady = 0;
    let totalNeedsFix = 0;

    const items = [...itemMap.values()].map((seed) => {
      const itemRecords = recordsByKey.get(seed.key) ?? [];
      const itemBatches = batchesByKey.get(seed.key) ?? [];

      let directReadyFromNotSent = 0;
      let directReadyFromNeedsFix = 0;
      for (const r of itemRecords) {
        const q = Number(r.quantity);
        if (r.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
          directReadyFromNeedsFix += q;
        } else {
          directReadyFromNotSent += q;
        }
      }

      let sentFromNotSent = 0;
      let sentFromNeedsFix = 0;
      let receivedReady = 0;
      let receivedNeedsFix = 0;

      const formattedBatches = itemBatches.map((b) => {
        const sentQty = this.round3(Number(b.sentQty));
        if (b.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
          sentFromNeedsFix += sentQty;
        } else {
          sentFromNotSent += sentQty;
        }

        let rawReady = 0;
        let rawNeedsFix = 0;
        const formattedReceipts = b.receipts.map((r) => {
          const rReady = this.round3(Number(r.readyQty));
          const rNeedsFix = this.round3(Number(r.needsFixQty));
          rawReady += rReady;
          rawNeedsFix += rNeedsFix;
          return {
            id: r.id,
            readyQty: rReady,
            needsFixQty: rNeedsFix,
            note: r.note,
            createdByName: r.createdBy.fullName,
            createdAt: r.createdAt,
          };
        });

        const batchReady = this.round3(rawReady);
        const batchNeedsFix = this.round3(rawNeedsFix);
        const receivedTotal = this.round3(batchReady + batchNeedsFix);
        receivedReady += batchReady;
        receivedNeedsFix += batchNeedsFix;

        return {
          id: b.id,
          orderMaterialId: b.orderMaterialId,
          accessoryColor: b.accessoryColor,
          clothColor: b.clothColor || null,
          workshop: b.workshop,
          processName: b.processName,
          sourcePool: b.sourcePool,
          sentQty,
          receivedReadyQty: batchReady,
          receivedNeedsFixQty: batchNeedsFix,
          receivedTotalQty: receivedTotal,
          remainingQty: Math.max(0, this.round3(sentQty - receivedTotal)),
          ratePerPieceMinor: b.ratePerPieceMinor,
          note: b.note,
          createdByName: b.createdBy.fullName,
          createdAt: b.createdAt,
          receipts: formattedReceipts,
        };
      });

      const totalSent = sentFromNotSent + sentFromNeedsFix;
      const totalReceived = receivedReady + receivedNeedsFix;

      const readyQty = this.round3(
        directReadyFromNotSent + directReadyFromNeedsFix + receivedReady,
      );
      const inPrepQty = Math.max(0, this.round3(totalSent - totalReceived));
      const needsFixQty = Math.max(
        0,
        this.round3(
          receivedNeedsFix - sentFromNeedsFix - directReadyFromNeedsFix,
        ),
      );
      const notSentQty = Math.max(
        0,
        this.round3(seed.neededQty - directReadyFromNotSent - sentFromNotSent),
      );

      totalNeeded += seed.neededQty;
      totalNotSent += notSentQty;
      totalInPrep += inPrepQty;
      totalReady += readyQty;
      totalNeedsFix += needsFixQty;

      return {
        ...seed,
        notSentQty,
        inPrepQty,
        readyQty,
        needsFixQty,
        records: itemRecords.map((r) => ({
          id: r.id,
          quantity: this.round3(Number(r.quantity)),
          processName: r.processName,
          sourcePool: r.sourcePool,
          note: r.note,
          createdByName: r.createdBy.fullName,
          createdAt: r.createdAt,
        })),
        batches: formattedBatches,
      };
    });

    return {
      totals: {
        neededQty: this.round3(totalNeeded),
        notSentQty: this.round3(totalNotSent),
        inPrepQty: this.round3(totalInPrep),
        readyQty: this.round3(totalReady),
        needsFixQty: this.round3(totalNeedsFix),
      },
      items,
    };
  }

  protected async getCurrentNeedsFixQty(
    tx: Prisma.TransactionClient,
    orderId: string,
    orderMaterialId: string,
    accessoryColor: string,
    clothColor: string,
  ) {
    const itemWhere = {
      orderId,
      orderMaterialId,
      accessoryColor: {
        equals: accessoryColor.trim(),
        mode: 'insensitive' as const,
      },
      clothColor: { equals: clothColor.trim(), mode: 'insensitive' as const },
    };

    const resentAgg = await tx.accessoryPrepBatch.aggregate({
      where: { ...itemWhere, sourcePool: AccessoryPrepSourcePool.NEEDS_FIX },
      _sum: { sentQty: true },
    });
    const receivedAgg = await tx.accessoryPrepReceipt.aggregate({
      where: { batch: itemWhere },
      _sum: { needsFixQty: true },
    });
    const directFixedAgg = await tx.accessoryPrepRecord.aggregate({
      where: { ...itemWhere, sourcePool: AccessoryPrepSourcePool.NEEDS_FIX },
      _sum: { quantity: true },
    });

    const receivedNeedsFix = Number(receivedAgg._sum.needsFixQty ?? 0);
    const resentFromNeedsFix = Number(resentAgg._sum.sentQty ?? 0);
    const directFixed = Number(directFixedAgg._sum.quantity ?? 0);

    return Math.max(
      0,
      this.round3(receivedNeedsFix - resentFromNeedsFix - directFixed),
    );
  }

  async recordAccessoryReady(
    orderId: string,
    dto: RecordAccessoryReadyDto,
    userId: string,
  ) {
    const cleanAccColor = dto.accessoryColor.trim();
    const cleanClothColor = dto.clothColor?.trim() ?? '';
    const cleanProcessName = dto.processName.trim();
    const sourcePool = dto.sourcePool ?? AccessoryPrepSourcePool.NOT_SENT;
    const qty = this.round3(Number(dto.quantity));

    if (!cleanAccColor || !cleanProcessName) {
      throw new BadRequestException('لون الإكسسوار واسم العملية مطلوبان');
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new BadRequestException('الكمية يجب أن تكون أكبر من صفر');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, orderId);

      const om = await tx.orderMaterial.findFirst({
        where: { id: dto.orderMaterialId, orderId, deletedAt: null },
        select: { id: true },
      });
      if (!om) throw new NotFoundException('الإكسسوار غير موجود في هذا الطلب');

      if (sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
        const availableFix = await this.getCurrentNeedsFixQty(
          tx,
          orderId,
          dto.orderMaterialId,
          cleanAccColor,
          cleanClothColor,
        );
        if (qty > availableFix) {
          throw new BadRequestException(
            `الكمية التي تحتاج تعديل حالياً هي ${availableFix} فقط`,
          );
        }
      }

      return tx.accessoryPrepRecord.create({
        data: {
          orderId,
          orderMaterialId: dto.orderMaterialId,
          accessoryColor: cleanAccColor,
          clothColor: cleanClothColor,
          sourcePool,
          quantity: new Prisma.Decimal(qty),
          processName: cleanProcessName,
          note: dto.note?.trim() || null,
          createdById: userId,
        },
      });
    }, TX_OPTIONS);
  }

  async createAccessoryPrepBatch(
    orderId: string,
    dto: CreateAccessoryPrepBatchDto,
    userId: string,
  ) {
    const cleanAccColor = dto.accessoryColor.trim();
    const cleanClothColor = dto.clothColor?.trim() ?? '';
    const cleanProcessName = dto.processName.trim();
    const sourcePool = dto.sourcePool ?? AccessoryPrepSourcePool.NOT_SENT;
    const sentQty = this.round3(Number(dto.sentQty));
    const ratePerPieceMinor = dto.ratePerPieceMinor ?? 0;

    if (!cleanAccColor || !cleanProcessName) {
      throw new BadRequestException('لون الإكسسوار واسم العملية مطلوبان');
    }
    if (!Number.isFinite(sentQty) || sentQty <= 0) {
      throw new BadRequestException('الكمية المرسلة يجب أن تكون أكبر من صفر');
    }
    if (!Number.isFinite(ratePerPieceMinor) || ratePerPieceMinor < 0) {
      throw new BadRequestException('أجرة القطعة يجب أن تكون رقماً غير سالب');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, orderId);

      const om = await tx.orderMaterial.findFirst({
        where: { id: dto.orderMaterialId, orderId, deletedAt: null },
        select: { id: true },
      });
      if (!om) throw new NotFoundException('الإكسسوار غير موجود في هذا الطلب');

      const workshop = await tx.workshop.findFirst({
        where: { id: dto.workshopId, deletedAt: null },
        select: { id: true },
      });
      if (!workshop) throw new NotFoundException('المشغل غير موجود');

      if (sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
        const availableFix = await this.getCurrentNeedsFixQty(
          tx,
          orderId,
          dto.orderMaterialId,
          cleanAccColor,
          cleanClothColor,
        );
        if (sentQty > availableFix) {
          throw new BadRequestException(
            `الكمية التي تحتاج تعديل حالياً هي ${availableFix} فقط`,
          );
        }
      }

      return tx.accessoryPrepBatch.create({
        data: {
          orderId,
          orderMaterialId: dto.orderMaterialId,
          accessoryColor: cleanAccColor,
          clothColor: cleanClothColor,
          workshopId: dto.workshopId,
          processName: cleanProcessName,
          sourcePool,
          sentQty: new Prisma.Decimal(sentQty),
          ratePerPieceMinor,
          note: dto.note?.trim() || null,
          createdById: userId,
        },
        include: {
          workshop: { select: { id: true, name: true } },
        },
      });
    }, TX_OPTIONS);
  }

  async receiveAccessoryPrepBatch(
    batchId: string,
    dto: ReceiveAccessoryPrepBatchDto,
    userId: string,
  ) {
    const rawReady = Number(dto.readyQty ?? 0);
    const rawNeedsFix = Number(dto.needsFixQty ?? 0);
    if (
      !Number.isFinite(rawReady) ||
      !Number.isFinite(rawNeedsFix) ||
      rawReady < 0 ||
      rawNeedsFix < 0
    ) {
      throw new BadRequestException('الكميات المدخلة غير صالحة');
    }

    const readyQty = this.round3(rawReady);
    const needsFixQty = this.round3(rawNeedsFix);
    const totalIncoming = this.round3(readyQty + needsFixQty);

    if (totalIncoming <= 0) {
      throw new BadRequestException(
        'يرجى إدخال العدد الجاهز أو العدد الذي يحتاج تعديل',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const batchMeta = await tx.accessoryPrepBatch.findUnique({
        where: { id: batchId },
        select: { orderId: true },
      });
      if (!batchMeta) throw new NotFoundException('دفعة التجهيز غير موجودة');

      // Lock order first, then re-read in case setAccessoryPrepStatus replaced the batch
      await this.lockOrder(tx, batchMeta.orderId);

      const batch = await tx.accessoryPrepBatch.findUnique({
        where: { id: batchId },
        select: {
          id: true,
          workshopId: true,
          processName: true,
          accessoryColor: true,
          clothColor: true,
          sentQty: true,
          ratePerPieceMinor: true,
          orderMaterial: {
            select: {
              customName: true,
              material: { select: { name: true } },
            },
          },
        },
      });
      if (!batch) throw new NotFoundException('دفعة التجهيز غير موجودة');

      const receivedAgg = await tx.accessoryPrepReceipt.aggregate({
        where: { batchId },
        _sum: { readyQty: true, needsFixQty: true },
      });
      const alreadyReceived = this.round3(
        Number(receivedAgg._sum.readyQty ?? 0) +
          Number(receivedAgg._sum.needsFixQty ?? 0),
      );
      const remaining = Math.max(
        0,
        this.round3(Number(batch.sentQty) - alreadyReceived),
      );

      if (totalIncoming > remaining) {
        throw new BadRequestException(
          `المتبقي للاستلام من هذه الدفعة هو ${remaining} فقط`,
        );
      }

      const receipt = await tx.accessoryPrepReceipt.create({
        data: {
          batchId,
          readyQty: new Prisma.Decimal(readyQty),
          needsFixQty: new Prisma.Decimal(needsFixQty),
          note: dto.note?.trim() || null,
          createdById: userId,
        },
      });

      // Charge workshop ledger for ready pieces when a per-piece rate is set
      if (readyQty > 0 && batch.ratePerPieceMinor > 0) {
        const chargeMinor = Math.round(readyQty * batch.ratePerPieceMinor);
        if (chargeMinor > 0) {
          const accName =
            batch.orderMaterial.material?.name ??
            batch.orderMaterial.customName ??
            'إكسسوار';
          const colorLabel = batch.clothColor
            ? `${batch.accessoryColor} (قماش ${batch.clothColor})`
            : batch.accessoryColor;

          await tx.workshopLedgerEntry.create({
            data: {
              workshopId: batch.workshopId,
              type: WorkshopLedgerEntryType.CHARGE,
              amountMinor: chargeMinor,
              accessoryPrepBatchId: batch.id,
              note: `تجهيز إكسسوار (${batch.processName}) — ${accName} ${colorLabel} × ${readyQty}`,
              createdById: userId,
            },
          });
        }
      }

      return receipt;
    }, TX_OPTIONS);
  }

  async setAccessoryPrepStatus(
    orderId: string,
    dto: SetAccessoryPrepStatusDto,
    userId: string,
  ) {
    const cleanAccColor = dto.accessoryColor.trim();
    const cleanClothColor = dto.clothColor?.trim() ?? '';
    if (!cleanAccColor) {
      throw new BadRequestException('لون الإكسسوار مطلوب');
    }

    const rawNotSent = Number(dto.notSentQty ?? 0);
    const rawInPrep = Number(dto.inPrepQty ?? 0);
    const rawReady = Number(dto.readyQty ?? 0);
    const rawNeedsFix = Number(dto.needsFixQty ?? 0);

    if (
      !Number.isFinite(rawNotSent) ||
      !Number.isFinite(rawInPrep) ||
      !Number.isFinite(rawReady) ||
      !Number.isFinite(rawNeedsFix) ||
      rawNotSent < 0 ||
      rawInPrep < 0 ||
      rawReady < 0 ||
      rawNeedsFix < 0
    ) {
      throw new BadRequestException('قيم الحالات يجب أن تكون أرقاماً غير سالبة');
    }

    const targetKey = this.prepKey(
      dto.orderMaterialId,
      cleanAccColor,
      cleanClothColor,
    );
    const targetNotSent = this.round3(rawNotSent);
    const targetInPrep = this.round3(rawInPrep);
    const targetReady = this.round3(rawReady);
    const targetNeedsFix = this.round3(rawNeedsFix);
    const cleanNote =
      dto.note !== undefined ? dto.note.trim() || null : undefined;

    await this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, orderId);

      const om = await tx.orderMaterial.findFirst({
        where: { id: dto.orderMaterialId, orderId, deletedAt: null },
        select: {
          id: true,
          quantity: true,
          note: true,
          breakdowns: {
            select: {
              color: true,
              clothColor: true,
              clothColors: true,
              qtyPerPiece: true,
              quantity: true,
            },
          },
        },
      });
      if (!om) {
        throw new NotFoundException('الإكسسوار غير موجود في هذا الطلب');
      }

      if (cleanNote !== undefined && cleanNote !== om.note) {
        await tx.orderMaterial.update({
          where: { id: om.id },
          data: {
            note: cleanNote,
            version: { increment: 1 },
          },
        });
      }

      let neededQty = 0;
      if (om.breakdowns.length === 0) {
        neededQty = this.round3(Number(om.quantity || 0));
      } else {
        const needsFabricPieces = om.breakdowns.some((breakdown) => {
          if (breakdown.qtyPerPiece == null) return false;
          const linked = breakdown.clothColors?.length
            ? breakdown.clothColors
            : breakdown.clothColor
              ? [breakdown.clothColor]
              : [];
          return linked.some((cc) => {
            const cleanCloth = cc.trim();
            return (
              Boolean(cleanCloth) &&
              this.prepKey(om.id, breakdown.color.trim(), cleanCloth) ===
                targetKey
            );
          });
        });

        const piecesByClothColor = new Map<string, number>();
        if (needsFabricPieces) {
          const fabrics = await tx.orderMaterial.findMany({
            where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
            select: {
              breakdowns: { select: { color: true, quantity: true } },
            },
          });
          for (const fabric of fabrics) {
            for (const breakdown of fabric.breakdowns) {
              const key = breakdown.color.trim().toLowerCase();
              piecesByClothColor.set(
                key,
                (piecesByClothColor.get(key) ?? 0) +
                  Number(breakdown.quantity || 0),
              );
            }
          }
        }

        for (const breakdown of om.breakdowns) {
          const accessoryColor = breakdown.color.trim();
          const perPiece =
            breakdown.qtyPerPiece != null
              ? Number(breakdown.qtyPerPiece)
              : null;
          const linkedClothColors = breakdown.clothColors?.length
            ? breakdown.clothColors
            : breakdown.clothColor
              ? [breakdown.clothColor]
              : [];

          if (linkedClothColors.length > 0) {
            for (const clothColor of linkedClothColors) {
              const cleanCloth = clothColor.trim();
              if (
                !cleanCloth ||
                this.prepKey(om.id, accessoryColor, cleanCloth) !== targetKey
              ) {
                continue;
              }
              const clothPieces =
                piecesByClothColor.get(cleanCloth.toLowerCase()) ?? 0;
              neededQty = this.round3(
                neededQty +
                  (perPiece != null
                    ? clothPieces * perPiece
                    : Number(breakdown.quantity || 0) /
                      linkedClothColors.length),
              );
            }
          } else if (this.prepKey(om.id, accessoryColor, '') === targetKey) {
            neededQty = this.round3(
              neededQty + Number(breakdown.quantity || 0),
            );
          }
        }
      }

      const sumTarget = this.round3(
        targetNotSent + targetInPrep + targetReady + targetNeedsFix,
      );
      if (Math.abs(sumTarget - neededQty) > 0.01) {
        throw new BadRequestException(
          `مجموع الكميات (${sumTarget}) يجب أن يساوي الكمية المطلوبة (${neededQty})`,
        );
      }

      const matchWhere = {
        orderId,
        orderMaterialId: om.id,
        accessoryColor: { equals: cleanAccColor, mode: 'insensitive' as const },
        clothColor: { equals: cleanClothColor, mode: 'insensitive' as const },
      };

      await tx.accessoryPrepRecord.deleteMany({ where: matchWhere });

      await tx.accessoryPrepBatch.deleteMany({ where: matchWhere });

      if (targetReady > 0) {
        await tx.accessoryPrepRecord.create({
          data: {
            orderId,
            orderMaterialId: om.id,
            accessoryColor: cleanAccColor,
            clothColor: cleanClothColor,
            sourcePool: AccessoryPrepSourcePool.NOT_SENT,
            quantity: new Prisma.Decimal(targetReady),
            processName: 'تعديل حالة',
            note: cleanNote ?? null,
            createdById: userId,
          },
        });
      }

      let defaultWorkshopId: string | null = null;
      const ensureDefaultWorkshop = async () => {
        if (defaultWorkshopId) return defaultWorkshopId;
        const existing = await tx.workshop.findFirst({
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        });
        if (existing) {
          defaultWorkshopId = existing.id;
          return defaultWorkshopId;
        }
        const created = await tx.workshop.create({
          data: {
            name: 'تجهيز داخلي',
            createdById: userId,
          },
          select: { id: true },
        });
        defaultWorkshopId = created.id;
        return defaultWorkshopId;
      };

      if (targetInPrep > 0) {
        const workshopId = await ensureDefaultWorkshop();
        await tx.accessoryPrepBatch.create({
          data: {
            orderId,
            orderMaterialId: om.id,
            accessoryColor: cleanAccColor,
            clothColor: cleanClothColor,
            workshopId,
            processName: 'تعديل حالة',
            sourcePool: AccessoryPrepSourcePool.NOT_SENT,
            sentQty: new Prisma.Decimal(targetInPrep),
            ratePerPieceMinor: 0,
            note: cleanNote ?? null,
            createdById: userId,
          },
        });
      }

      if (targetNeedsFix > 0) {
        const workshopId = await ensureDefaultWorkshop();
        // Source pool must be NOT_SENT so receivedNeedsFix is not cancelled by sentFromNeedsFix
        const batch = await tx.accessoryPrepBatch.create({
          data: {
            orderId,
            orderMaterialId: om.id,
            accessoryColor: cleanAccColor,
            clothColor: cleanClothColor,
            workshopId,
            processName: 'تعديل حالة',
            sourcePool: AccessoryPrepSourcePool.NOT_SENT,
            sentQty: new Prisma.Decimal(targetNeedsFix),
            ratePerPieceMinor: 0,
            note: cleanNote ?? null,
            createdById: userId,
          },
          select: { id: true },
        });
        await tx.accessoryPrepReceipt.create({
          data: {
            batchId: batch.id,
            readyQty: new Prisma.Decimal(0),
            needsFixQty: new Prisma.Decimal(targetNeedsFix),
            note: cleanNote ?? 'تعديل حالة',
            createdById: userId,
          },
        });
      }
    }, TX_OPTIONS);

    return this.getOrderAccessoryPrep(orderId);
  }

  protected async syncMaterialStepStatus(
    tx: Prisma.TransactionClient,
    orderId: string,
    stepType: 'CLOTH' | 'ACCESSORIES',
  ) {
    const step = await tx.orderStep.findUnique({
      where: {
        orderId_type: { orderId, type: stepType as OrderStepType },
      },
      select: { id: true, status: true, startedAt: true },
    });
    if (!step || step.status === OrderStepStatus.SKIPPED) return;

    const existing = await tx.orderMaterial.findFirst({
      where: {
        orderId,
        deletedAt: null,
        kind:
          stepType === 'CLOTH'
            ? MaterialKind.FABRIC
            : { in: [MaterialKind.ACCESSORY, MaterialKind.ACCESSORY_ASSEMBLY] },
      },
      select: { id: true },
    });
    const hasMaterials = existing !== null;

    if (hasMaterials && step.status !== OrderStepStatus.DONE) {
      await tx.orderStep.update({
        where: { id: step.id },
        data: {
          status: OrderStepStatus.DONE,
          startedAt: step.startedAt ?? new Date(),
          doneAt: new Date(),
          version: { increment: 1 },
        },
      });
    } else if (!hasMaterials && step.status !== OrderStepStatus.NOT_STARTED) {
      await tx.orderStep.update({
        where: { id: step.id },
        data: {
          status: OrderStepStatus.NOT_STARTED,
          doneAt: null,
          version: { increment: 1 },
        },
      });
    }
  }
}
