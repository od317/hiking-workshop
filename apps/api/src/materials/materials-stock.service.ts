import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { CreateMovementDto } from './dto/create-movement.dto';
import { CreateMaterialAdjustmentDto } from './dto/create-adjustment.dto';
import {
  MaterialKind,
  OrderStepStatus,
  OrderStepType,
  Prisma,
  StockMovementType,
} from '@prisma/client';
import { MaterialsPreparationService } from './materials-preparation.service';

export class MaterialsStockService extends MaterialsPreparationService {
  protected normalizeRolls(rolls?: number[] | null): number[] | null {
    if (!Array.isArray(rolls)) return null;
    const cleaned = rolls
      .map((r) => Math.round(Number(r) * 1000) / 1000)
      .filter((r) => !Number.isNaN(r) && r > 0);
    return cleaned.length > 0 ? cleaned : null;
  }

  protected sumRolls(rolls?: number[] | null): number {
    if (!Array.isArray(rolls) || rolls.length === 0) return 0;
    return (
      Math.round(rolls.reduce((acc, r) => acc + Number(r || 0), 0) * 1000) /
      1000
    );
  }

  protected isWeightUnit(unit: string) {
    const u = unit.trim().toLowerCase();
    return u === 'كغ' || u === 'كيلو' || u === 'kg';
  }

  protected isMeterUnit(unit: string) {
    const u = unit.trim().toLowerCase();
    return u === 'متر' || u === 'م' || u === 'm';
  }

  protected deriveVariantSnapshot(
    variant: {
      rolls: Prisma.JsonValue | null;
      rollsCount: Prisma.Decimal | null;
      meters: Prisma.Decimal | null;
      weight: Prisma.Decimal | null;
    },
    unit: string,
    currentStock: number,
  ) {
    const rollsArr = Array.isArray(variant.rolls)
      ? (variant.rolls as number[]).filter((r) => Number(r) > 0)
      : [];

    const rollsCount =
      variant.rollsCount != null ? Number(variant.rollsCount) : rollsArr.length;

    const weight =
      variant.weight != null
        ? Number(variant.weight)
        : this.isWeightUnit(unit)
          ? currentStock
          : null;

    const meters =
      variant.meters != null
        ? Number(variant.meters)
        : this.isMeterUnit(unit)
          ? currentStock
          : null;

    return { rollsCount, meters, weight };
  }

  protected async recalculateOrderAccessories(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    const fabrics = await tx.orderMaterial.findMany({
      where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
      include: { breakdowns: true },
    });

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

    const accessories = await tx.orderMaterial.findMany({
      where: { orderId, kind: MaterialKind.ACCESSORY, deletedAt: null },
      include: { breakdowns: true },
    });

    for (const acc of accessories) {
      if (acc.breakdowns.length === 0) continue;
      let accTotal = 0;

      for (const b of acc.breakdowns) {
        if (b.qtyPerPiece == null) {
          accTotal += Number(b.quantity);
          continue;
        }

        const linkedClothColors = b.clothColors?.length
          ? b.clothColors
          : b.clothColor
            ? [b.clothColor]
            : [];
        const pieces = linkedClothColors.reduce(
          (sum, cc) =>
            sum + (piecesByClothColor.get(cc.trim().toLowerCase()) ?? 0),
          0,
        );
        const needed = pieces * Number(b.qtyPerPiece);
        accTotal += needed;

        if (
          Number(b.quantity) !== needed ||
          (b.materialVariantId && Number(b.stockUsedQty ?? -1) !== needed)
        ) {
          await tx.orderMaterialBreakdown.update({
            where: { id: b.id },
            data: {
              quantity: new Prisma.Decimal(needed),
              ...(b.materialVariantId
                ? { stockUsedQty: new Prisma.Decimal(needed) }
                : {}),
            },
          });
        }
      }

      if (Number(acc.quantity) !== accTotal) {
        await tx.orderMaterial.update({
          where: { id: acc.id },
          data: { quantity: new Prisma.Decimal(accTotal) },
        });
      }
    }
    await this.syncAccessoryFittingStep(tx, orderId, accessories.length > 0);
  }

  protected async syncAccessoryFittingStep(
    tx: Prisma.TransactionClient,
    orderId: string,
    hasAccessories: boolean,
  ) {
    const fittingStep = await tx.orderStep.findFirst({
      where: { orderId, type: OrderStepType.ACCESSORY_FITTING },
      select: { id: true, status: true },
    });
    if (!fittingStep) return;

    if (hasAccessories && fittingStep.status === OrderStepStatus.SKIPPED) {
      await tx.orderStep.update({
        where: { id: fittingStep.id },
        data: {
          status: OrderStepStatus.NOT_STARTED,
          version: { increment: 1 },
        },
      });
    } else if (
      !hasAccessories &&
      fittingStep.status === OrderStepStatus.NOT_STARTED
    ) {
      await tx.orderStep.update({
        where: { id: fittingStep.id },
        data: {
          status: OrderStepStatus.SKIPPED,
          version: { increment: 1 },
        },
      });
    }
  }

  protected buildDesiredVariantUsageMap(
    breakdowns: Array<{
      materialVariantId?: string | null;
      stockUsedQty?: Prisma.Decimal | number | null;
    }>,
    explicitUsages?: Array<{ variantId: string; quantity: number }>,
  ): Map<string | null, number> {
    const desired = new Map<string | null, number>();

    if (explicitUsages !== undefined) {
      for (const u of explicitUsages) {
        if (u.quantity > 0) {
          desired.set(
            u.variantId,
            Math.round(((desired.get(u.variantId) ?? 0) + u.quantity) * 1000) /
              1000,
          );
        }
      }
      return desired;
    }

    for (const b of breakdowns) {
      const used = Number(b.stockUsedQty ?? 0);
      if (b.materialVariantId && used > 0) {
        desired.set(
          b.materialVariantId,
          Math.round(((desired.get(b.materialVariantId) ?? 0) + used) * 1000) /
            1000,
        );
      }
    }
    return desired;
  }

  protected async reconcileOrderMaterialStock(
    tx: Prisma.TransactionClient,
    params: {
      orderId: string;
      orderMaterialId: string;
      materialId: string;
      unit: string;
      materialName: string;
      desiredByVariant: Map<string | null, number>;
      userId: string;
      note?: string | null;
    },
  ) {
    const existingMovements = await tx.stockMovement.findMany({
      where: { orderMaterialId: params.orderMaterialId },
      select: { variantId: true, quantity: true },
    });

    const deductedByVariant = new Map<string | null, number>();
    for (const m of existingMovements) {
      const key = m.variantId ?? null;
      deductedByVariant.set(
        key,
        (deductedByVariant.get(key) ?? 0) - Number(m.quantity),
      );
    }

    const allKeys = new Set<string | null>([
      ...deductedByVariant.keys(),
      ...params.desiredByVariant.keys(),
    ]);

    for (const variantId of allKeys) {
      const alreadyDeducted = deductedByVariant.get(variantId) ?? 0;
      const desired = Math.max(0, params.desiredByVariant.get(variantId) ?? 0);
      const delta = desired - alreadyDeducted;

      if (Math.abs(delta) < 0.0005) continue;

      if (delta > 0) {
        const agg = await tx.stockMovement.aggregate({
          where: variantId ? { variantId } : { materialId: params.materialId },
          _sum: { quantity: true },
        });
        const available = Number(agg._sum.quantity ?? 0);
        if (available - delta < 0) {
          throw new BadRequestException(
            `الرصيد غير كافٍ في المستودع لـ ${params.materialName}. المتوفر: ${available} ${params.unit}`,
          );
        }

        await tx.stockMovement.create({
          data: {
            materialId: params.materialId,
            variantId,
            orderId: params.orderId,
            orderMaterialId: params.orderMaterialId,
            type: StockMovementType.OUT,
            quantity: new Prisma.Decimal(-delta),
            note: params.note?.trim() || 'حجز للطلب',
            createdById: params.userId,
          },
        });
      } else {
        await tx.stockMovement.create({
          data: {
            materialId: params.materialId,
            variantId,
            orderId: params.orderId,
            orderMaterialId: params.orderMaterialId,
            type: StockMovementType.IN,
            quantity: new Prisma.Decimal(Math.abs(delta)),
            note: 'إرجاع رصيد بعد تعديل/حذف من الطلب',
            createdById: params.userId,
          },
        });
      }
    }
  }

  async create(dto: CreateMaterialDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const materialUnit =
        dto.unit?.trim() || (dto.kind === MaterialKind.FABRIC ? 'كغ' : 'حبة');
      const materialRolls = this.normalizeRolls(dto.rolls);

      const material = await tx.material.create({
        data: {
          kind: dto.kind,
          name: dto.name.trim(),
          color: dto.color?.trim() || null,
          unit: materialUnit,
          unitCostMinor: dto.unitCostMinor ?? null,
          supplier: dto.supplier?.trim() || null,
          attachmentId: dto.attachmentId ?? null,
          note: dto.note?.trim() || null,
          shrinkageWidthPct:
            dto.shrinkageWidthPct != null
              ? new Prisma.Decimal(dto.shrinkageWidthPct)
              : dto.kind === MaterialKind.FABRIC
                ? new Prisma.Decimal(0)
                : null,
          shrinkageLengthPct:
            dto.shrinkageLengthPct != null
              ? new Prisma.Decimal(dto.shrinkageLengthPct)
              : dto.kind === MaterialKind.FABRIC
                ? new Prisma.Decimal(0)
                : null,
          ...(materialRolls ? { rolls: materialRolls } : {}),
          createdById: userId,
        },
      });

      if (dto.variants?.length) {
        this.validateUniqueColorNumbers(dto.variants);

        for (const v of dto.variants) {
          const variantRolls = this.normalizeRolls(v.rolls);

          const createdVar = await tx.materialVariant.create({
            data: {
              materialId: material.id,
              color: v.color.trim(),
              colorNum:
                v.colorNum != null && Number(v.colorNum) > 0
                  ? Math.round(Number(v.colorNum))
                  : null,
              unitCostMinor: v.unitCostMinor ?? null,
              attachmentId: v.attachmentId ?? null,
              width:
                v.width != null && Number(v.width) > 0
                  ? new Prisma.Decimal(v.width)
                  : null,
              height:
                v.height != null && Number(v.height) > 0
                  ? new Prisma.Decimal(v.height)
                  : null,
              edgeSpace:
                v.edgeSpace != null && Number(v.edgeSpace) >= 0
                  ? new Prisma.Decimal(v.edgeSpace)
                  : null,
              pieceCount:
                v.pieceCount != null && Number(v.pieceCount) >= 0
                  ? Math.round(Number(v.pieceCount))
                  : null,
              ...(variantRolls ? { rolls: variantRolls } : {}),
            },
          });

          const initQty = variantRolls
            ? this.sumRolls(variantRolls)
            : Number(v.initialQty ?? 0);

          if (initQty > 0) {
            await tx.stockMovement.create({
              data: {
                materialId: material.id,
                variantId: createdVar.id,
                type: StockMovementType.IN,
                quantity: new Prisma.Decimal(initQty),
                note: 'رصيد افتتاحي',
                createdById: userId,
              },
            });
          }
        }
      } else {
        const fallbackQty =
          materialRolls && materialRolls.length > 0
            ? this.sumRolls(materialRolls)
            : Number(dto.initialQty ?? 0);

        if (fallbackQty > 0) {
          await tx.stockMovement.create({
            data: {
              materialId: material.id,
              type: StockMovementType.IN,
              quantity: new Prisma.Decimal(fallbackQty),
              note: 'رصيد افتتاحي',
              createdById: userId,
            },
          });
        }
      }

      // ⚡ ACCESSORY_ASSEMBLY: consume component stock for each color of the assembly
      if (dto.kind === MaterialKind.ACCESSORY_ASSEMBLY) {
        const comps = dto.components ?? [];
        if (comps.length < 2) {
          throw new BadRequestException(
            'يجب اختيار إكسسوارين على الأقل لتركيب الإكسسوار',
          );
        }

        // Determine how many assembly pieces this material represents
        // (sum of all variant initialQty, or fallback initialQty)
        const assemblyPieces = dto.variants?.length
          ? dto.variants.reduce(
              (sum, v) =>
                sum +
                (this.normalizeRolls(v.rolls)
                  ? this.sumRolls(this.normalizeRolls(v.rolls))
                  : Number(v.initialQty ?? 0)),
              0,
            )
          : Number(dto.initialQty ?? 0);

        const multiplier = assemblyPieces > 0 ? assemblyPieces : 1;

        for (const comp of comps) {
          const compMat = await tx.material.findFirst({
            where: { id: comp.materialId, deletedAt: null },
            include: { variants: { where: { deletedAt: null } } },
          });
          if (!compMat) {
            throw new NotFoundException('Component accessory not found');
          }

          const matchedVariant =
            (comp.variantId
              ? compMat.variants.find((v) => v.id === comp.variantId)
              : null) ??
            (comp.color
              ? compMat.variants.find(
                  (v) =>
                    v.color.trim().toLowerCase() ===
                    comp.color!.trim().toLowerCase(),
                )
              : null) ??
            null;

          const agg = await tx.stockMovement.aggregate({
            where: matchedVariant
              ? { variantId: matchedVariant.id }
              : { materialId: compMat.id },
            _sum: { quantity: true },
          });
          const available = Number(agg._sum.quantity ?? 0);
          const qty =
            Math.round(Number(comp.quantity) * multiplier * 1000) / 1000;

          if (available - qty < 0) {
            throw new BadRequestException(
              `الرصيد غير كافٍ للون/المادة "${compMat.name}". المتوفر: ${available} ${compMat.unit}`,
            );
          }

          await tx.stockMovement.create({
            data: {
              materialId: compMat.id,
              variantId: matchedVariant?.id ?? null,
              type: StockMovementType.OUT,
              quantity: new Prisma.Decimal(-qty),
              note: `مستخدم في تركيب: ${material.name}`,
              createdById: userId,
            },
          });
        }
      }

      return this.findOneInTx(tx, material.id);
    });
  }

  protected async findOneInTx(tx: Prisma.TransactionClient, id: string) {
    const material = await tx.material.findFirst({
      where: { id, deletedAt: null },
      include: {
        attachment: true,
        variants: {
          where: { deletedAt: null },
          include: { attachment: true },
          orderBy: { createdAt: 'asc' },
        },
        movements: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    if (!material) throw new NotFoundException('Material not found');

    const [totalAgg, variantSums] = await Promise.all([
      tx.stockMovement.aggregate({
        where: { materialId: id },
        _sum: { quantity: true },
      }),
      tx.stockMovement.groupBy({
        by: ['variantId'],
        where: { materialId: id, variantId: { not: null } },
        _sum: { quantity: true },
      }),
    ]);

    const varStockMap = new Map(
      variantSums
        .filter((s) => s.variantId)
        .map((s) => [s.variantId!, Number(s._sum.quantity ?? 0)]),
    );

    return {
      ...material,
      attachment: this.withAttachmentUrl(material.attachment),
      currentStock: Number(totalAgg._sum.quantity ?? 0),
      variants: material.variants.map((v) => ({
        ...v,
        attachment: this.withAttachmentUrl(v.attachment),
        currentStock: varStockMap.get(v.id) ?? 0,
      })),
    };
  }

  async findAll(filters?: { kind?: MaterialKind; search?: string }) {
    const materials = await this.prisma.material.findMany({
      where: {
        deletedAt: null,
        ...(filters?.kind ? { kind: filters.kind } : {}),
        ...(filters?.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                { color: { contains: filters.search, mode: 'insensitive' } },
                {
                  supplier: { contains: filters.search, mode: 'insensitive' },
                },
                {
                  variants: {
                    some: {
                      deletedAt: null,
                      color: { contains: filters.search, mode: 'insensitive' },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        attachment: true,
        variants: {
          where: { deletedAt: null },
          include: { attachment: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (materials.length === 0) return [];

    const materialIds = materials.map((m) => m.id);
    const [matSums, varSums] = await Promise.all([
      this.prisma.stockMovement.groupBy({
        by: ['materialId'],
        where: { materialId: { in: materialIds } },
        _sum: { quantity: true },
      }),
      this.prisma.stockMovement.groupBy({
        by: ['variantId'],
        where: { materialId: { in: materialIds }, variantId: { not: null } },
        _sum: { quantity: true },
      }),
    ]);

    const stockMap = new Map(
      matSums.map((s) => [s.materialId, Number(s._sum.quantity ?? 0)]),
    );
    const varStockMap = new Map(
      varSums
        .filter((s) => s.variantId)
        .map((s) => [s.variantId!, Number(s._sum.quantity ?? 0)]),
    );

    // ⚡ Active reservation badges per variant (matches by variantId OR materialId + color + width/height)
    const variantByMatColor = new Map<string, string>();
    for (const m of materials) {
      for (const v of m.variants) {
        const key = `${m.id}\0${v.color.trim().toLowerCase()}\0${v.width != null ? Number(v.width) : ''}\0${v.height != null ? Number(v.height) : ''}`;
        variantByMatColor.set(key, v.id);
      }
    }

    const allVariantIds = materials.flatMap((m) => m.variants.map((v) => v.id));

    // Right after computing allVariantIds in findAll():
    const firstAdjByVariant = new Map<
      string,
      {
        rollsCountBefore: Prisma.Decimal | null;
        metersBefore: Prisma.Decimal | null;
        weightBefore: Prisma.Decimal | null;
      }
    >();

    if (allVariantIds.length > 0) {
      const adjs = await this.prisma.$queryRaw<
        Array<{
          variantId: string;
          rollsCountBefore: Prisma.Decimal | null;
          metersBefore: Prisma.Decimal | null;
          weightBefore: Prisma.Decimal | null;
        }>
      >(Prisma.sql`
        SELECT DISTINCT ON ("variantId")
          "variantId",
          "rollsCountBefore",
          "metersBefore",
          "weightBefore"
        FROM "MaterialAdjustment"
        WHERE "variantId" IN (${Prisma.join(
          allVariantIds.map((variantId) => Prisma.sql`${variantId}::uuid`),
        )})
        ORDER BY "variantId", "createdAt" ASC
      `);
      for (const a of adjs) {
        firstAdjByVariant.set(a.variantId, a);
      }
    }

    const activeBreakdowns = await this.prisma.orderMaterialBreakdown.findMany({
      where: {
        orderMaterial: {
          deletedAt: null,
          order: { deletedAt: null },
        },
        OR: [
          { orderMaterial: { materialId: { in: materialIds } } },
          ...(allVariantIds.length > 0
            ? [{ materialVariantId: { in: allVariantIds } }]
            : []),
        ],
      },
      select: {
        materialVariantId: true,
        color: true,
        width: true,
        height: true,
        stockUsedQty: true,
        qtyPerPiece: true,
        quantity: true,
        orderMaterial: { select: { orderId: true, materialId: true } },
      },
    });

    const varOrdersMap = new Map<string, Set<string>>();
    const varReservedMap = new Map<string, number>();
    const varCutMap = new Map<string, number>();

    const activeOrderIds = [
      ...new Set(activeBreakdowns.map((b) => b.orderMaterial.orderId)),
    ];
    const cutByOrderColorSize = new Map<string, number>();
    const cutByOrderColor = new Map<string, number>();

    if (activeOrderIds.length > 0) {
      const lines = await this.prisma.orderLine.findMany({
        where: { orderId: { in: activeOrderIds } },
        include: { cuttingRecords: { select: { quantity: true } } },
      });

      for (const l of lines) {
        const cKey = l.color.trim().toLowerCase();
        const sKey = l.size.trim().toLowerCase();
        const cutSum = Math.max(
          0,
          l.cuttingRecords.reduce((s, r) => s + r.quantity, 0),
        );
        cutByOrderColorSize.set(`${l.orderId}\0${cKey}\0${sKey}`, cutSum);
        cutByOrderColor.set(
          `${l.orderId}\0${cKey}`,
          (cutByOrderColor.get(`${l.orderId}\0${cKey}`) ?? 0) + cutSum,
        );
      }
    }

    const activeBreakdownsWithSize =
      await this.prisma.orderMaterialBreakdown.findMany({
        where: {
          orderMaterial: {
            deletedAt: null,
            order: { deletedAt: null },
          },
          OR: [
            { orderMaterial: { materialId: { in: materialIds } } },
            ...(allVariantIds.length > 0
              ? [{ materialVariantId: { in: allVariantIds } }]
              : []),
          ],
        },
        select: {
          materialVariantId: true,
          color: true,
          size: true,
          width: true,
          height: true,
          stockUsedQty: true,
          qtyPerPiece: true,
          quantity: true,
          orderMaterial: { select: { orderId: true, materialId: true } },
        },
      });

    const seenCutKeys = new Set<string>();

    for (const b of activeBreakdownsWithSize) {
      const matId = b.orderMaterial.materialId;
      let resolvedVarId: string | undefined = b.materialVariantId ?? undefined;

      if (!resolvedVarId && matId) {
        const bWidth = b.width != null ? Number(b.width) : '';
        const bHeight = b.height != null ? Number(b.height) : '';
        resolvedVarId =
          variantByMatColor.get(
            `${matId}\0${b.color.trim().toLowerCase()}\0${bWidth}\0${bHeight}`,
          ) ??
          variantByMatColor.get(
            `${matId}\0${b.color.trim().toLowerCase()}\0\0`,
          ) ??
          variantByMatColor.get(
            `${matId}\0${b.color.trim().toLowerCase()}\0${bWidth}\0`,
          ) ??
          variantByMatColor.get(
            `${matId}\0${b.color.trim().toLowerCase()}\0\0${bHeight}`,
          );
      }
      if (!resolvedVarId) continue;

      const set = varOrdersMap.get(resolvedVarId) ?? new Set<string>();
      set.add(b.orderMaterial.orderId);
      varOrdersMap.set(resolvedVarId, set);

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

      varReservedMap.set(
        resolvedVarId,
        Math.round(((varReservedMap.get(resolvedVarId) ?? 0) + used) * 1000) /
          1000,
      );

      const colorLower = b.color.trim().toLowerCase();
      if (b.size?.trim()) {
        const lineKey = `${resolvedVarId}\0${b.orderMaterial.orderId}\0${colorLower}\0${b.size.trim().toLowerCase()}`;
        if (!seenCutKeys.has(lineKey)) {
          seenCutKeys.add(lineKey);
          const cutQty =
            cutByOrderColorSize.get(
              `${b.orderMaterial.orderId}\0${colorLower}\0${b.size.trim().toLowerCase()}`,
            ) ?? 0;
          if (perPiece > 0 && cutQty > 0) {
            const consumed = Math.min(cutQty, ordered) * perPiece;
            varCutMap.set(
              resolvedVarId,
              Math.round(
                ((varCutMap.get(resolvedVarId) ?? 0) + consumed) * 1000,
              ) / 1000,
            );
          }
        }
      } else {
        const ocKey = `${resolvedVarId}\0${b.orderMaterial.orderId}\0${colorLower}`;
        if (!seenCutKeys.has(ocKey)) {
          seenCutKeys.add(ocKey);
          const cutQty =
            cutByOrderColor.get(`${b.orderMaterial.orderId}\0${colorLower}`) ??
            0;
          if (perPiece > 0 && cutQty > 0) {
            const consumed = cutQty * perPiece;
            varCutMap.set(
              resolvedVarId,
              Math.round(
                ((varCutMap.get(resolvedVarId) ?? 0) + consumed) * 1000,
              ) / 1000,
            );
          }
        }
      }
    }

    return materials.map((m) => ({
      ...m,
      attachment: this.withAttachmentUrl(m.attachment),
      currentStock: stockMap.get(m.id) ?? 0,
      variants: m.variants.map((v) => {
        const currentStock = varStockMap.get(v.id) ?? 0;
        const currentSnap = this.deriveVariantSnapshot(v, m.unit, currentStock);
        const firstAdj = firstAdjByVariant.get(v.id);

        const originalRollsCount = firstAdj
          ? Number(firstAdj.rollsCountBefore ?? currentSnap.rollsCount)
          : currentSnap.rollsCount;
        const originalMeters = firstAdj
          ? firstAdj.metersBefore != null
            ? Number(firstAdj.metersBefore)
            : null
          : currentSnap.meters;
        const originalWeight = firstAdj
          ? firstAdj.weightBefore != null
            ? Number(firstAdj.weightBefore)
            : null
          : currentSnap.weight;

        return {
          ...v,
          attachment: this.withAttachmentUrl(v.attachment),
          currentStock,
          reservedOrderCount: varOrdersMap.get(v.id)?.size ?? 0,
          reservedTotalQty: varReservedMap.get(v.id) ?? 0,
          cutTotalQty: varCutMap.get(v.id) ?? 0,
          originalRollsCount,
          originalMeters,
          originalWeight,
          currentRollsCount: currentSnap.rollsCount,
          currentMeters: currentSnap.meters,
          currentWeight: currentSnap.weight,
        };
      }),
    }));
  }

  findOne(id: string) {
    return this.findOneInTx(this.prisma, id);
  }

  async update(id: string, dto: UpdateMaterialDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.material.findFirst({
        where: { id, deletedAt: null },
        include: { variants: { where: { deletedAt: null } } },
      });
      if (!existing) throw new NotFoundException('Material not found');

      const materialRolls =
        dto.rolls !== undefined ? this.normalizeRolls(dto.rolls) : undefined;

      await tx.material.update({
        where: { id },
        data: {
          ...(dto.kind !== undefined ? { kind: dto.kind } : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
          ...(dto.unitCostMinor !== undefined
            ? { unitCostMinor: dto.unitCostMinor }
            : {}),
          ...(dto.supplier !== undefined
            ? { supplier: dto.supplier?.trim() || null }
            : {}),
          ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}),
          ...(dto.shrinkageWidthPct !== undefined
            ? {
                shrinkageWidthPct:
                  dto.shrinkageWidthPct != null
                    ? new Prisma.Decimal(dto.shrinkageWidthPct)
                    : null,
              }
            : {}),
          ...(dto.shrinkageLengthPct !== undefined
            ? {
                shrinkageLengthPct:
                  dto.shrinkageLengthPct != null
                    ? new Prisma.Decimal(dto.shrinkageLengthPct)
                    : null,
              }
            : {}),
          ...(materialRolls !== undefined
            ? { rolls: materialRolls ?? Prisma.DbNull }
            : {}),
          version: { increment: 1 },
        },
      });

      if (dto.variants !== undefined) {
        this.validateUniqueColorNumbers(dto.variants);

        const keepIds = new Set<string>();

        for (const v of dto.variants) {
          const variantRolls =
            v.rolls !== undefined ? this.normalizeRolls(v.rolls) : undefined;
          const targetStock = variantRolls
            ? this.sumRolls(variantRolls)
            : v.initialQty !== undefined
              ? Number(v.initialQty)
              : null;

          if (v.id && existing.variants.some((ev) => ev.id === v.id)) {
            keepIds.add(v.id);
            await tx.materialVariant.update({
              where: { id: v.id },
              data: {
                color: v.color.trim(),
                colorNum:
                  v.colorNum != null && Number(v.colorNum) > 0
                    ? Math.round(Number(v.colorNum))
                    : null,
                unitCostMinor: v.unitCostMinor ?? null,
                attachmentId: v.attachmentId ?? null,
                width:
                  v.width != null && Number(v.width) > 0
                    ? new Prisma.Decimal(v.width)
                    : null,
                height:
                  v.height != null && Number(v.height) > 0
                    ? new Prisma.Decimal(v.height)
                    : null,
                edgeSpace:
                  v.edgeSpace != null && Number(v.edgeSpace) >= 0
                    ? new Prisma.Decimal(v.edgeSpace)
                    : null,
                pieceCount:
                  v.pieceCount != null && Number(v.pieceCount) >= 0
                    ? Math.round(Number(v.pieceCount))
                    : null,
                ...(variantRolls !== undefined
                  ? { rolls: variantRolls ?? Prisma.DbNull }
                  : {}),
              },
            });

            if (targetStock !== null) {
              const agg = await tx.stockMovement.aggregate({
                where: { variantId: v.id },
                _sum: { quantity: true },
              });
              const current = Number(agg._sum.quantity ?? 0);
              const delta = targetStock - current;
              if (delta !== 0) {
                await tx.stockMovement.create({
                  data: {
                    materialId: id,
                    variantId: v.id,
                    type: StockMovementType.ADJUST,
                    quantity: new Prisma.Decimal(delta),
                    note: 'تعديل يدوي للرصيد',
                    createdById: userId,
                  },
                });
              }
            }
          } else {
            const createdVar = await tx.materialVariant.create({
              data: {
                materialId: id,
                color: v.color.trim(),
                colorNum:
                  v.colorNum != null && Number(v.colorNum) > 0
                    ? Math.round(Number(v.colorNum))
                    : null,
                unitCostMinor: v.unitCostMinor ?? null,
                attachmentId: v.attachmentId ?? null,
                width:
                  v.width != null && Number(v.width) > 0
                    ? new Prisma.Decimal(v.width)
                    : null,
                height:
                  v.height != null && Number(v.height) > 0
                    ? new Prisma.Decimal(v.height)
                    : null,
                edgeSpace:
                  v.edgeSpace != null && Number(v.edgeSpace) >= 0
                    ? new Prisma.Decimal(v.edgeSpace)
                    : null,
                pieceCount:
                  v.pieceCount != null && Number(v.pieceCount) >= 0
                    ? Math.round(Number(v.pieceCount))
                    : null,
                ...(variantRolls ? { rolls: variantRolls } : {}),
              },
            });
            keepIds.add(createdVar.id);

            const initQty = variantRolls
              ? this.sumRolls(variantRolls)
              : Number(v.initialQty ?? 0);

            if (initQty > 0) {
              await tx.stockMovement.create({
                data: {
                  materialId: id,
                  variantId: createdVar.id,
                  type: StockMovementType.IN,
                  quantity: new Prisma.Decimal(initQty),
                  note: 'رصيد افتتاحي',
                  createdById: userId,
                },
              });
            }
          }
        }

        const removedIds = existing.variants
          .filter((ev) => !keepIds.has(ev.id))
          .map((ev) => ev.id);

        if (removedIds.length > 0) {
          await tx.materialVariant.updateMany({
            where: { id: { in: removedIds } },
            data: { deletedAt: new Date() },
          });
        }
      }

      return this.findOneInTx(tx, id);
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.material.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Material not found');

    await this.prisma.material.update({
      where: { id },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    return { deleted: true };
  }

  async recordMovement(
    materialId: string,
    dto: CreateMovementDto,
    userId: string,
  ) {
    if (dto.quantity === 0) {
      throw new BadRequestException('Quantity cannot be zero');
    }
    if (
      (dto.type === StockMovementType.IN ||
        dto.type === StockMovementType.OUT) &&
      dto.quantity < 0
    ) {
      throw new BadRequestException('Quantity must be positive for IN and OUT');
    }

    const signedQty =
      dto.type === StockMovementType.OUT ? -dto.quantity : dto.quantity;

    return this.prisma.$transaction(async (tx) => {
      const material = await tx.material.findFirst({
        where: { id: materialId, deletedAt: null },
      });
      if (!material) throw new NotFoundException('Material not found');

      if (dto.variantId) {
        const variant = await tx.materialVariant.findFirst({
          where: { id: dto.variantId, materialId, deletedAt: null },
        });
        if (!variant) throw new NotFoundException('Material color not found');
      }

      const agg = await tx.stockMovement.aggregate({
        where: dto.variantId ? { variantId: dto.variantId } : { materialId },
        _sum: { quantity: true },
      });
      const currentStock = Number(agg._sum.quantity ?? 0);
      const nextStock = currentStock + signedQty;

      if (nextStock < 0) {
        throw new BadRequestException(
          `الرصيد غير كافٍ. المتوفر: ${currentStock} ${material.unit}`,
        );
      }

      const movement = await tx.stockMovement.create({
        data: {
          materialId,
          variantId: dto.variantId ?? null,
          type: dto.type,
          quantity: new Prisma.Decimal(signedQty),
          orderId: dto.orderId,
          note: dto.note?.trim(),
          createdById: userId,
        },
      });

      return { movement, currentStock: nextStock };
    });
  }

  async createAdjustment(
    materialId: string,
    variantId: string,
    dto: CreateMaterialAdjustmentDto,
    userId: string,
  ) {
    const hasChange =
      dto.rollsDelta !== undefined ||
      dto.rollsCountAfter !== undefined ||
      dto.metersAfter !== undefined ||
      dto.weightAfter !== undefined;

    if (!hasChange) {
      throw new BadRequestException(
        'يرجى إدخال قيمة واحدة على الأقل للتسوية (رولات، أمتار، أو وزن)',
      );
    }

    const round3 = (n: number) => Math.round(n * 1000) / 1000;

    return this.prisma.$transaction(async (tx) => {
      const material = await tx.material.findFirst({
        where: { id: materialId, deletedAt: null },
        select: { id: true, name: true, unit: true },
      });
      if (!material) throw new NotFoundException('Material not found');

      const variant = await tx.materialVariant.findFirst({
        where: { id: variantId, materialId, deletedAt: null },
      });
      if (!variant) throw new NotFoundException('Material color not found');

      const stockAgg = await tx.stockMovement.aggregate({
        where: { variantId },
        _sum: { quantity: true },
      });
      const currentStock = round3(Number(stockAgg._sum.quantity ?? 0));

      const before = this.deriveVariantSnapshot(
        variant,
        material.unit,
        currentStock,
      );

      let rollsCountAfter = before.rollsCount;
      let rollsDelta: number | null = null;

      if (dto.rollsDelta !== undefined) {
        rollsDelta = round3(dto.rollsDelta);
        rollsCountAfter = Math.max(0, round3(before.rollsCount + rollsDelta));
      } else if (dto.rollsCountAfter !== undefined) {
        rollsCountAfter = Math.max(0, round3(dto.rollsCountAfter));
        rollsDelta = round3(rollsCountAfter - before.rollsCount);
      }

      const metersAfter =
        dto.metersAfter !== undefined
          ? Math.max(0, round3(dto.metersAfter))
          : before.meters;

      const weightAfter =
        dto.weightAfter !== undefined
          ? Math.max(0, round3(dto.weightAfter))
          : before.weight;

      await tx.materialVariant.update({
        where: { id: variantId },
        data: {
          rollsCount: new Prisma.Decimal(rollsCountAfter),
          ...(metersAfter != null
            ? { meters: new Prisma.Decimal(metersAfter) }
            : {}),
          ...(weightAfter != null
            ? { weight: new Prisma.Decimal(weightAfter) }
            : {}),
        },
      });

      // Keep StockMovement in sync when the unit matches weight or meters
      let stockDelta = 0;
      if (
        this.isWeightUnit(material.unit) &&
        weightAfter != null &&
        dto.weightAfter !== undefined
      ) {
        stockDelta = round3(weightAfter - currentStock);
      } else if (
        this.isMeterUnit(material.unit) &&
        metersAfter != null &&
        dto.metersAfter !== undefined
      ) {
        stockDelta = round3(metersAfter - currentStock);
      }

      if (Math.abs(stockDelta) >= 0.001) {
        await tx.stockMovement.create({
          data: {
            materialId,
            variantId,
            type: StockMovementType.ADJUST,
            quantity: new Prisma.Decimal(stockDelta),
            note: dto.note?.trim()
              ? `تسوية: ${dto.note.trim()}`
              : 'تسوية يدوية للمخزون',
            createdById: userId,
          },
        });
      }

      const adjustment = await tx.materialAdjustment.create({
        data: {
          materialId,
          variantId,
          rollsDelta:
            rollsDelta != null ? new Prisma.Decimal(rollsDelta) : null,
          rollsDeltaLabel: dto.rollsDeltaLabel?.trim() || null,
          rollsCountBefore: new Prisma.Decimal(before.rollsCount),
          rollsCountAfter: new Prisma.Decimal(rollsCountAfter),
          metersBefore:
            before.meters != null ? new Prisma.Decimal(before.meters) : null,
          metersAfter:
            metersAfter != null ? new Prisma.Decimal(metersAfter) : null,
          weightBefore:
            before.weight != null ? new Prisma.Decimal(before.weight) : null,
          weightAfter:
            weightAfter != null ? new Prisma.Decimal(weightAfter) : null,
          note: dto.note?.trim() || null,
          createdById: userId,
        },
        include: {
          variant: { select: { id: true, color: true } },
          createdBy: { select: { fullName: true } },
        },
      });

      return adjustment;
    });
  }
}
