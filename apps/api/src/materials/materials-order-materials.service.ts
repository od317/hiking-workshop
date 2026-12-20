import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AddOrderMaterialDto } from './dto/add-order-material.dto';
import { UpdateOrderMaterialDto } from './dto/update-order-material.dto';
import { UpdateBreakdownLinkDto } from './dto/update-breakdown-link.dto';
import { MaterialKind, Prisma } from '@prisma/client';
import { MaterialsStockService } from './materials-stock.service';

const ACTIVITY_HISTORY_LIMIT = 60;
const TX_OPTIONS = { maxWait: 5000, timeout: 15000 };

export class MaterialsOrderMaterialsService extends MaterialsStockService {
  async addOrderMaterial(
    orderId: string,
    dto: AddOrderMaterialDto,
    userId: string,
  ) {
    if (!dto.materialId && !dto.customName?.trim()) {
      throw new BadRequestException(
        'Either materialId or customName is required',
      );
    }

    const breakdowns = this.normalizeBreakdowns(dto.kind, dto.breakdowns);
    const initialQty =
      dto.kind === MaterialKind.FABRIC
        ? breakdowns.length > 0
          ? breakdowns.reduce((sum, b) => sum + Number(b.quantity), 0)
          : Number(dto.quantity ?? 0)
        : Number(dto.quantity ?? 0);

    if (!Number.isFinite(initialQty) || initialQty < 0) {
      throw new BadRequestException('Quantity must be a non-negative number');
    }
    if (dto.kind === MaterialKind.FABRIC && initialQty <= 0) {
      throw new BadRequestException('Total quantity must be greater than zero');
    }

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, deletedAt: null },
        select: { id: true },
      });
      if (!order) throw new NotFoundException('Order not found');

      await this.lockOrder(tx, orderId);

      let unit = dto.unit?.trim();
      let materialRecord: { name: string; unit: string } | null = null;

      if (dto.materialId) {
        const material = await tx.material.findFirst({
          where: { id: dto.materialId, deletedAt: null },
          select: { name: true, unit: true },
        });
        if (!material) throw new NotFoundException('Material not found');
        materialRecord = material;
        unit = unit || material.unit;
      }

      if (!unit) {
        throw new BadRequestException('unit is required for custom materials');
      }

      const created = await tx.orderMaterial.create({
        data: {
          orderId,
          kind: dto.kind,
          materialId: dto.materialId,
          customName: dto.customName?.trim(),
          customColor: dto.customColor?.trim(),
          customAttachmentId: dto.customAttachmentId,
          quantity: new Prisma.Decimal(initialQty),
          unit,
          note: dto.note?.trim(),
          createdById: userId,
          ...(breakdowns.length ? { breakdowns: { create: breakdowns } } : {}),
        },
        select: { id: true },
      });

      await this.recalculateOrderAccessories(tx, orderId);
      if (dto.kind === MaterialKind.FABRIC) {
        await this.syncOrderLinesFromFabrics(tx, orderId, userId);
      }

      await this.syncMaterialStepStatus(
        tx,
        orderId,
        dto.kind === MaterialKind.FABRIC ? 'CLOTH' : 'ACCESSORIES',
      );

      const finalItem = await tx.orderMaterial.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          material: true,
          customAttachment: true,
          breakdowns: { include: { attachment: true } },
        },
      });

      if (
        dto.materialId &&
        materialRecord &&
        dto.deductFromStock !== false &&
        !(
          dto.kind === MaterialKind.FABRIC &&
          !this.isMeterUnit(materialRecord.unit)
        )
      ) {
        const desiredByVariant = this.buildDesiredVariantUsageMap(
          finalItem.breakdowns,
          dto.variantUsages,
        );

        if (
          desiredByVariant.size === 0 &&
          dto.variantUsages === undefined &&
          !finalItem.breakdowns.some((b) => b.materialVariantId) &&
          Number(finalItem.quantity) > 0
        ) {
          const variantCount = await tx.materialVariant.count({
            where: { materialId: dto.materialId, deletedAt: null },
          });
          if (variantCount === 0) {
            desiredByVariant.set(null, Number(finalItem.quantity));
          }
        }

        if (desiredByVariant.size > 0) {
          await this.reconcileOrderMaterialStock(tx, {
            orderId,
            orderMaterialId: created.id,
            materialId: dto.materialId,
            unit: materialRecord.unit,
            materialName: materialRecord.name,
            desiredByVariant,
            userId,
            note: dto.note,
          });
        }
      }

      return finalItem;
    }, TX_OPTIONS);
  }

  async listOrderMaterials(orderId: string, kind?: MaterialKind) {
    const items = await this.prisma.orderMaterial.findMany({
      where: {
        orderId,
        deletedAt: null,
        ...(kind ? { kind } : {}),
      },
      include: {
        material: { include: { attachment: true } },
        customAttachment: true,
        breakdowns: {
          include: {
            attachment: true,
            materialVariant: { include: { attachment: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return items.map((om) => ({
      ...om,
      material: om.material
        ? {
            ...om.material,
            attachment: this.withAttachmentUrl(om.material.attachment),
          }
        : null,
      customAttachment: this.withAttachmentUrl(om.customAttachment),
      breakdowns: om.breakdowns.map((b) => ({
        ...b,
        attachment: this.withAttachmentUrl(b.attachment),
        materialVariant: b.materialVariant
          ? {
              ...b.materialVariant,
              attachment: this.withAttachmentUrl(b.materialVariant.attachment),
            }
          : null,
      })),
    }));
  }

  async getActivity(materialId: string, variantId?: string) {
    const [material, targetVariant] = await Promise.all([
      this.prisma.material.findFirst({
        where: { id: materialId, deletedAt: null },
        select: { id: true, name: true, unit: true, kind: true },
      }),
      variantId
        ? this.prisma.materialVariant.findFirst({
            where: { id: variantId, materialId, deletedAt: null },
            select: {
              id: true,
              color: true,
              rolls: true,
              rollsCount: true,
              meters: true,
              weight: true,
            },
          })
        : Promise.resolve(null),
    ]);

    if (!material) throw new NotFoundException('Material not found');

    const [breakdowns, movements, adjustments, variantStockAgg] =
      await Promise.all([
        this.prisma.orderMaterialBreakdown.findMany({
          where: {
            orderMaterial: {
              deletedAt: null,
              order: { deletedAt: null },
            },
            ...(targetVariant
              ? {
                  OR: [
                    { materialVariantId: targetVariant.id },
                    {
                      orderMaterial: { materialId },
                      materialVariantId: null,
                      color: {
                        equals: targetVariant.color,
                        mode: 'insensitive',
                      },
                    },
                  ],
                }
              : variantId
                ? { materialVariantId: variantId }
                : {
                    OR: [
                      { orderMaterial: { materialId } },
                      { materialVariant: { materialId } },
                    ],
                  }),
          },
          select: {
            color: true,
            size: true,
            quantity: true,
            qtyPerPiece: true,
            stockUsedQty: true,
            materialVariantId: true,
            materialVariant: { select: { id: true, color: true } },
            orderMaterial: {
              select: {
                id: true,
                orderId: true,
                order: {
                  select: {
                    id: true,
                    orderNumber: true,
                    title: true,
                    customer: { select: { name: true } },
                  },
                },
              },
            },
          },
          orderBy: { orderMaterial: { createdAt: 'desc' } },
        }),
        this.prisma.stockMovement.findMany({
          where: {
            materialId,
            ...(targetVariant
              ? { OR: [{ variantId: targetVariant.id }, { variantId: null }] }
              : variantId
                ? { variantId }
                : {}),
          },
          select: {
            id: true,
            type: true,
            quantity: true,
            note: true,
            createdAt: true,
            variant: { select: { id: true, color: true } },
            order: { select: { id: true, orderNumber: true, title: true } },
            createdBy: { select: { fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: ACTIVITY_HISTORY_LIMIT,
        }),
        this.prisma.materialAdjustment.findMany({
          where: {
            materialId,
            ...(targetVariant ? { variantId: targetVariant.id } : {}),
          },
          select: {
            id: true,
            rollsDelta: true,
            rollsDeltaLabel: true,
            rollsCountBefore: true,
            rollsCountAfter: true,
            metersBefore: true,
            metersAfter: true,
            weightBefore: true,
            weightAfter: true,
            note: true,
            createdAt: true,
            variant: { select: { id: true, color: true } },
            createdBy: { select: { fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: ACTIVITY_HISTORY_LIMIT,
        }),
        targetVariant
          ? this.prisma.stockMovement.aggregate({
              where: { variantId: targetVariant.id },
              _sum: { quantity: true },
            })
          : Promise.resolve({ _sum: { quantity: 0 } }),
      ]);

    let reconciliation: {
      original: {
        rollsCount: number;
        meters: number | null;
        weight: number | null;
      };
      current: {
        rollsCount: number;
        meters: number | null;
        weight: number | null;
      };
    } | null = null;

    if (targetVariant) {
      const currentStock = this.round3(
        Number(variantStockAgg._sum.quantity ?? 0),
      );
      const current = this.deriveVariantSnapshot(
        targetVariant,
        material.unit,
        currentStock,
      );

      // Avoid stale "original" when history exceeds ACTIVITY_HISTORY_LIMIT
      const firstAdj =
        adjustments.length === ACTIVITY_HISTORY_LIMIT
          ? await this.prisma.materialAdjustment.findFirst({
              where: { materialId, variantId: targetVariant.id },
              orderBy: { createdAt: 'asc' },
              select: {
                rollsCountBefore: true,
                metersBefore: true,
                weightBefore: true,
              },
            })
          : adjustments.length > 0
            ? adjustments[adjustments.length - 1]
            : null;

      const original = firstAdj
        ? {
            rollsCount: Number(firstAdj.rollsCountBefore ?? current.rollsCount),
            meters:
              firstAdj.metersBefore != null
                ? Number(firstAdj.metersBefore)
                : null,
            weight:
              firstAdj.weightBefore != null
                ? Number(firstAdj.weightBefore)
                : null,
          }
        : current;

      reconciliation = { original, current };
    }

    const orderIdsSet = new Set<string>();
    const neededLineKeys = new Set<string>();
    const neededOrderColors = new Set<string>();

    for (const b of breakdowns) {
      const oid = b.orderMaterial.orderId;
      const cLower = b.color.trim().toLowerCase();
      orderIdsSet.add(oid);
      if (b.size?.trim()) {
        neededLineKeys.add(`${oid}\0${cLower}\0${b.size.trim().toLowerCase()}`);
      } else {
        neededOrderColors.add(`${oid}\0${cLower}`);
      }
    }

    const cutByOrderColorSize = new Map<string, number>();
    const cutByOrderColor = new Map<string, number>();

    if (orderIdsSet.size > 0) {
      const lines = await this.prisma.orderLine.findMany({
        where: { orderId: { in: [...orderIdsSet] } },
        select: { id: true, orderId: true, color: true, size: true },
      });

      const relevantLines: Array<{
        id: string;
        lineKey: string;
        ocKey: string;
      }> = [];
      for (const l of lines) {
        const cKey = l.color.trim().toLowerCase();
        const sKey = l.size.trim().toLowerCase();
        const lineKey = `${l.orderId}\0${cKey}\0${sKey}`;
        const ocKey = `${l.orderId}\0${cKey}`;
        if (neededLineKeys.has(lineKey) || neededOrderColors.has(ocKey)) {
          relevantLines.push({ id: l.id, lineKey, ocKey });
        }
      }

      if (relevantLines.length > 0) {
        const cutSums = await this.prisma.cuttingRecord.groupBy({
          by: ['orderLineId'],
          where: { orderLineId: { in: relevantLines.map((l) => l.id) } },
          _sum: { quantity: true },
        });
        const cutByLineId = new Map(
          cutSums.map((row) => [
            row.orderLineId,
            Math.max(0, row._sum.quantity ?? 0),
          ]),
        );

        for (const l of relevantLines) {
          const cutSum = cutByLineId.get(l.id) ?? 0;
          if (cutSum === 0) continue;
          cutByOrderColorSize.set(
            l.lineKey,
            (cutByOrderColorSize.get(l.lineKey) ?? 0) + cutSum,
          );
          cutByOrderColor.set(
            l.ocKey,
            (cutByOrderColor.get(l.ocKey) ?? 0) + cutSum,
          );
        }
      }
    }

    type ResAgg = {
      key: string;
      orderId: string;
      orderNumber: string;
      orderTitle: string | null;
      customerName: string;
      variantId: string | null;
      color: string;
      reservedQty: number;
      cutConsumedQty: number;
      orderedPieces: number;
      cutPieces: number;
      seenLines: Set<string>;
      seenOrderColors: Set<string>;
    };

    const grouped = new Map<string, ResAgg>();

    for (const b of breakdowns) {
      const order = b.orderMaterial.order;
      const color = b.materialVariant?.color ?? b.color.trim();
      const colorLower = b.color.trim().toLowerCase();
      const groupKey = `${order.id}\0${b.materialVariantId ?? color.toLowerCase()}`;

      let agg = grouped.get(groupKey);
      if (!agg) {
        agg = {
          key: groupKey,
          orderId: order.id,
          orderNumber: order.orderNumber,
          orderTitle: order.title ?? null,
          customerName: order.customer.name,
          variantId: b.materialVariantId ?? null,
          color,
          reservedQty: 0,
          cutConsumedQty: 0,
          orderedPieces: 0,
          cutPieces: 0,
          seenLines: new Set(),
          seenOrderColors: new Set(),
        };
        grouped.set(groupKey, agg);
      }

      const ordered = Math.round(Number(b.quantity) || 0);
      const perPiece =
        b.qtyPerPiece != null && Number(b.qtyPerPiece) > 0
          ? Number(b.qtyPerPiece)
          : b.stockUsedQty != null && ordered > 0
            ? Number(b.stockUsedQty) / ordered
            : 0;
      const used =
        b.stockUsedQty != null
          ? Number(b.stockUsedQty)
          : perPiece > 0
            ? ordered * perPiece
            : 0;

      agg.reservedQty += used;
      agg.orderedPieces += ordered;

      if (b.size?.trim()) {
        const lineKey = `${order.id}\0${colorLower}\0${b.size.trim().toLowerCase()}`;
        if (!agg.seenLines.has(lineKey)) {
          agg.seenLines.add(lineKey);
          const cutQty = cutByOrderColorSize.get(lineKey) ?? 0;
          agg.cutPieces += cutQty;
          if (perPiece > 0 && cutQty > 0) {
            agg.cutConsumedQty += Math.min(cutQty, ordered) * perPiece;
          }
        }
      } else {
        const ocKey = `${order.id}\0${colorLower}`;
        if (!agg.seenOrderColors.has(ocKey)) {
          agg.seenOrderColors.add(ocKey);
          const cutQty = cutByOrderColor.get(ocKey) ?? 0;
          agg.cutPieces += cutQty;
          if (perPiece > 0 && cutQty > 0) {
            agg.cutConsumedQty += cutQty * perPiece;
          }
        }
      }
    }

    const reservations = [...grouped.values()]
      .filter((r) => r.reservedQty > 0 || r.orderedPieces > 0)
      .map((r) => {
        const cutStatus: 'NOT_CUT' | 'PARTIAL' | 'CUT' =
          r.orderedPieces > 0 && r.cutPieces >= r.orderedPieces
            ? 'CUT'
            : r.cutPieces > 0
              ? 'PARTIAL'
              : 'NOT_CUT';

        return {
          orderId: r.orderId,
          orderNumber: r.orderNumber,
          orderTitle: r.orderTitle,
          customerName: r.customerName,
          variantId: r.variantId,
          color: r.color,
          reservedQty: this.round3(r.reservedQty),
          cutConsumedQty: this.round3(r.cutConsumedQty),
          orderedPieces: r.orderedPieces,
          cutPieces: r.cutPieces,
          cutStatus,
        };
      });

    return {
      material,
      reservations,
      movements: movements.map((m) => ({
        id: m.id,
        type: m.type,
        quantity: Number(m.quantity),
        note: m.note ?? null,
        createdAt: m.createdAt,
        variant: m.variant,
        order: m.order,
        createdByName: m.createdBy.fullName,
      })),
      reconciliation,
      adjustments: adjustments.map((a) => ({
        id: a.id,
        variant: a.variant,
        rollsDelta: a.rollsDelta != null ? Number(a.rollsDelta) : null,
        rollsDeltaLabel: a.rollsDeltaLabel ?? null,
        rollsCountBefore:
          a.rollsCountBefore != null ? Number(a.rollsCountBefore) : null,
        rollsCountAfter:
          a.rollsCountAfter != null ? Number(a.rollsCountAfter) : null,
        metersBefore: a.metersBefore != null ? Number(a.metersBefore) : null,
        metersAfter: a.metersAfter != null ? Number(a.metersAfter) : null,
        weightBefore: a.weightBefore != null ? Number(a.weightBefore) : null,
        weightAfter: a.weightAfter != null ? Number(a.weightAfter) : null,
        note: a.note ?? null,
        createdByName: a.createdBy.fullName,
        createdAt: a.createdAt,
      })),
    };
  }

  async updateOrderMaterial(
    orderId: string,
    id: string,
    dto: UpdateOrderMaterialDto,
    userId: string,
  ) {
    if (dto.unit !== undefined && !dto.unit.trim()) {
      throw new BadRequestException('unit cannot be empty');
    }

    const hasBreakdowns = dto.breakdowns !== undefined;

    return this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, orderId);

      const existing = await tx.orderMaterial.findFirst({
        where: { id, orderId, deletedAt: null },
        select: { id: true, kind: true, materialId: true },
      });
      if (!existing) throw new NotFoundException('Order material not found');

      const breakdowns = hasBreakdowns
        ? this.normalizeBreakdowns(existing.kind, dto.breakdowns)
        : undefined;

      const totalQty =
        existing.kind === MaterialKind.FABRIC && hasBreakdowns
          ? breakdowns!.length > 0
            ? breakdowns!.reduce((sum, b) => sum + Number(b.quantity), 0)
            : dto.quantity !== undefined
              ? Number(dto.quantity)
              : undefined
          : dto.quantity !== undefined
            ? Number(dto.quantity)
            : undefined;

      if (
        totalQty !== undefined &&
        (!Number.isFinite(totalQty) || totalQty < 0)
      ) {
        throw new BadRequestException('Quantity must be a non-negative number');
      }

      let effectiveMaterialId =
        dto.materialId !== undefined ? dto.materialId : existing.materialId;

      if (!effectiveMaterialId && breakdowns?.length) {
        const firstVarId = breakdowns.find(
          (b) => b.materialVariantId,
        )?.materialVariantId;
        if (firstVarId) {
          const variant = await tx.materialVariant.findUnique({
            where: { id: firstVarId },
            select: { materialId: true },
          });
          if (variant) effectiveMaterialId = variant.materialId;
        }
      }

      const materialChanged = effectiveMaterialId !== existing.materialId;

      // Validate target material before mutating orderMaterial
      let targetMaterial: {
        name: string;
        unit: string;
        kind: MaterialKind;
      } | null = null;
      if (effectiveMaterialId) {
        targetMaterial = await tx.material.findFirst({
          where: {
            id: effectiveMaterialId,
            ...(materialChanged ? { deletedAt: null } : {}),
          },
          select: { name: true, unit: true, kind: true },
        });
        if (materialChanged && !targetMaterial) {
          throw new NotFoundException('Material not found');
        }
      }

      // Preserve existing breakdowns if variantUsages is sent without breakdowns
      const existingBreakdownsForStock =
        !hasBreakdowns && dto.variantUsages !== undefined && effectiveMaterialId
          ? await tx.orderMaterialBreakdown.findMany({
              where: { orderMaterialId: id },
            })
          : [];

      if (hasBreakdowns) {
        await tx.orderMaterialBreakdown.deleteMany({
          where: { orderMaterialId: id },
        });
      }

      await tx.orderMaterial.update({
        where: { id },
        data: {
          ...(materialChanged ? { materialId: effectiveMaterialId } : {}),
          ...(dto.customName !== undefined
            ? { customName: dto.customName?.trim() || null }
            : {}),
          ...(dto.customColor !== undefined
            ? { customColor: dto.customColor?.trim() || null }
            : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
          ...(totalQty !== undefined
            ? { quantity: new Prisma.Decimal(totalQty) }
            : {}),
          ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}),
          ...(breakdowns?.length ? { breakdowns: { create: breakdowns } } : {}),
          version: { increment: 1 },
        },
      });

      await this.recalculateOrderAccessories(tx, orderId);
      if (existing.kind === MaterialKind.FABRIC && hasBreakdowns) {
        await this.syncOrderLinesFromFabrics(tx, orderId, userId);
      }

      await this.syncMaterialStepStatus(
        tx,
        orderId,
        existing.kind === MaterialKind.FABRIC ? 'CLOTH' : 'ACCESSORIES',
      );

      // Release prior material's stock deduction when switching or unlinking
      if (materialChanged && existing.materialId) {
        const previousMaterial = await tx.material.findFirst({
          where: { id: existing.materialId },
          select: { name: true, unit: true },
        });
        if (previousMaterial) {
          await this.reconcileOrderMaterialStock(tx, {
            orderId,
            orderMaterialId: id,
            materialId: existing.materialId,
            unit: previousMaterial.unit,
            materialName: previousMaterial.name,
            desiredByVariant: new Map(),
            userId,
          });
        }
      }

      if (
        effectiveMaterialId &&
        targetMaterial &&
        (materialChanged || dto.variantUsages !== undefined || hasBreakdowns)
      ) {
        const skipMeterToKgDeduct =
          targetMaterial.kind === MaterialKind.FABRIC &&
          !this.isMeterUnit(targetMaterial.unit);

        const desiredByVariant = skipMeterToKgDeduct
          ? new Map<string | null, number>()
          : this.buildDesiredVariantUsageMap(
              hasBreakdowns ? (breakdowns ?? []) : existingBreakdownsForStock,
              dto.variantUsages,
            );

        await this.reconcileOrderMaterialStock(tx, {
          orderId,
          orderMaterialId: id,
          materialId: effectiveMaterialId,
          unit: targetMaterial.unit,
          materialName: targetMaterial.name,
          desiredByVariant,
          userId,
          note: dto.note ?? null,
        });
      }

      return tx.orderMaterial.findUniqueOrThrow({
        where: { id },
        include: {
          material: { include: { attachment: true } },
          customAttachment: true,
          breakdowns: {
            include: {
              attachment: true,
              materialVariant: { include: { attachment: true } },
            },
          },
        },
      });
    }, TX_OPTIONS);
  }

  async deleteOrderMaterial(orderId: string, id: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, orderId);

      const existing = await tx.orderMaterial.findFirst({
        where: { id, orderId, deletedAt: null },
        select: {
          id: true,
          kind: true,
          materialId: true,
          breakdowns: { select: { color: true } },
        },
      });
      if (!existing) throw new NotFoundException('Order material not found');

      await tx.orderMaterial.update({
        where: { id },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });

      if (
        existing.kind === MaterialKind.FABRIC &&
        existing.breakdowns.length > 0
      ) {
        const deletedColors = new Set(
          existing.breakdowns.map((b) => b.color.trim().toLowerCase()),
        );

        const remainingFabrics = await tx.orderMaterial.findMany({
          where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
          select: { breakdowns: { select: { color: true } } },
        });
        const remainingColors = new Set<string>();
        for (const f of remainingFabrics) {
          for (const b of f.breakdowns) {
            remainingColors.add(b.color.trim().toLowerCase());
          }
        }

        // Skip touching accessory breakdowns if every deleted color still exists
        let anyColorRemoved = false;
        for (const c of deletedColors) {
          if (!remainingColors.has(c)) {
            anyColorRemoved = true;
            break;
          }
        }

        if (anyColorRemoved) {
          const accBreakdowns = await tx.orderMaterialBreakdown.findMany({
            where: {
              orderMaterial: {
                orderId,
                kind: {
                  in: [MaterialKind.ACCESSORY, MaterialKind.ACCESSORY_ASSEMBLY],
                },
                deletedAt: null,
              },
            },
            select: { id: true, clothColor: true, clothColors: true },
          });

          const updatesByPayload = new Map<
            string,
            {
              ids: string[];
              clothColor: string | null;
              clothColors: string[];
            }
          >();

          for (const b of accBreakdowns) {
            const currentList = b.clothColors?.length
              ? b.clothColors
              : b.clothColor
                ? [b.clothColor]
                : [];
            if (currentList.length === 0) continue;

            const kept: string[] = [];
            const seen = new Set<string>();
            for (const raw of currentList) {
              const trimmed = raw.trim();
              if (!trimmed) continue;
              const key = trimmed.toLowerCase();
              if (!remainingColors.has(key) || seen.has(key)) continue;
              seen.add(key);
              kept.push(trimmed);
            }

            const nextPrimary = kept[0] ?? null;
            const changed =
              (b.clothColor ?? null) !== nextPrimary ||
              (b.clothColors ?? []).join('\0') !== kept.join('\0');

            if (!changed) continue;

            const payloadKey = `${nextPrimary ?? ''}\x01${kept.join('\0')}`;
            const bucket = updatesByPayload.get(payloadKey);
            if (bucket) {
              bucket.ids.push(b.id);
            } else {
              updatesByPayload.set(payloadKey, {
                ids: [b.id],
                clothColor: nextPrimary,
                clothColors: kept,
              });
            }
          }

          for (const group of updatesByPayload.values()) {
            await tx.orderMaterialBreakdown.updateMany({
              where: { id: { in: group.ids } },
              data: {
                clothColor: group.clothColor,
                clothColors: group.clothColors,
              },
            });
          }
        }
      }

      await this.recalculateOrderAccessories(tx, orderId);
      if (existing.kind === MaterialKind.FABRIC) {
        await this.syncOrderLinesFromFabrics(tx, orderId, userId);
      }

      await this.syncMaterialStepStatus(
        tx,
        orderId,
        existing.kind === MaterialKind.FABRIC ? 'CLOTH' : 'ACCESSORIES',
      );

      if (existing.materialId) {
        // Omit deletedAt filter so deductions for soft-deleted materials still reverse
        const material = await tx.material.findFirst({
          where: { id: existing.materialId },
          select: { name: true, unit: true },
        });

        if (material) {
          await this.reconcileOrderMaterialStock(tx, {
            orderId,
            orderMaterialId: id,
            materialId: existing.materialId,
            unit: material.unit,
            materialName: material.name,
            desiredByVariant: new Map(),
            userId,
          });
        }
      }
    }, TX_OPTIONS);

    return { deleted: true };
  }

  async updateBreakdownLink(
    orderId: string,
    breakdownId: string,
    dto: UpdateBreakdownLinkDto,
  ) {
    const normalized = this.normalizeClothColors(
      dto.clothColors,
      dto.clothColor,
    );

    return this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, orderId);

      const breakdown = await tx.orderMaterialBreakdown.findFirst({
        where: {
          id: breakdownId,
          orderMaterial: { orderId, deletedAt: null },
        },
        select: { id: true },
      });
      if (!breakdown) throw new NotFoundException('Breakdown not found');

      await tx.orderMaterialBreakdown.update({
        where: { id: breakdownId },
        data: {
          clothColors: normalized.clothColors,
          clothColor: normalized.clothColor,
        },
      });

      await this.syncMaterialStepStatus(tx, orderId, 'ACCESSORIES');
      await this.recalculateOrderAccessories(tx, orderId);

      return tx.orderMaterialBreakdown.findUniqueOrThrow({
        where: { id: breakdownId },
        include: { attachment: true },
      });
    });
  }
}
