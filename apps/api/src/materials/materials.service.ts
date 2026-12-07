import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MaterialKind,
  OrderStepStatus,
  OrderStepType,
  Prisma,
  StockMovementType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMaterialDto } from './dto/create-material.dto';
import { CreateMovementDto } from './dto/create-movement.dto';
import { AddOrderMaterialDto } from './dto/add-order-material.dto';
import { UpdateOrderMaterialDto } from './dto/update-order-material.dto';
import { UpdateBreakdownLinkDto } from './dto/update-breakdown-link.dto';
import { UpdateColorImageDto } from './dto/update-color-image.dto';

const LINE_ACTIVITY_COUNTS = {
  cuttingRecords: true,
  holds: true,
  workshopBatches: true,
  ironingRecords: true,
  accessoryFittingRecords: true,
  qualityChecks: true,
  deliveryItems: true,
  returnItems: true,
} as const;

@Injectable()
export class MaterialsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Syncs OrderColor and OrderLine rows from all active FABRIC breakdowns
   * so Cutting, Workshop, Finishing, QC, and Delivery immediately see the sizes & quantities.
   */
  private async syncOrderLinesFromFabrics(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    const fabrics = await tx.orderMaterial.findMany({
      where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
      include: { breakdowns: true },
    });

    const desired = new Map<
      string,
      { color: string; size: string; orderedQty: number }
    >();
    const colors = new Set<string>();

    for (const f of fabrics) {
      for (const b of f.breakdowns) {
        const color = b.color.trim();
        const size = b.size?.trim();
        if (!color || !size) continue;

        colors.add(color);
        const key = `${color}\0${size}`;
        const qty = Math.round(Number(b.quantity));
        const prev = desired.get(key);
        if (prev) {
          prev.orderedQty += qty;
        } else {
          desired.set(key, { color, size, orderedQty: qty });
        }
      }
    }

    if (colors.size > 0) {
      await tx.orderColor.createMany({
        data: [...colors].map((name) => ({ orderId, name })),
        skipDuplicates: true,
      });
    }

    for (const line of desired.values()) {
      if (line.orderedQty <= 0) continue;
      await tx.orderLine.upsert({
        where: {
          orderId_color_size: {
            orderId,
            color: line.color,
            size: line.size,
          },
        },
        create: {
          orderId,
          color: line.color,
          size: line.size,
          orderedQty: line.orderedQty,
        },
        update: {
          orderedQty: line.orderedQty,
          version: { increment: 1 },
        },
      });
    }

    const existingLines = await tx.orderLine.findMany({
      where: { orderId },
      include: { _count: { select: LINE_ACTIVITY_COUNTS } },
    });

    const staleIds = existingLines
      .filter((l) => {
        const key = `${l.color.trim()}\0${l.size.trim()}`;
        if (desired.has(key)) return false;
        return Object.values(l._count).every((n) => n === 0);
      })
      .map((l) => l.id);

    if (staleIds.length > 0) {
      await tx.orderLine.deleteMany({
        where: { id: { in: staleIds } },
      });
    }
  }

  create(dto: CreateMaterialDto, userId: string) {
    return this.prisma.material.create({
      data: {
        kind: dto.kind,
        name: dto.name.trim(),
        color: dto.color?.trim(),
        unit: dto.unit.trim(),
        unitCostMinor: dto.unitCostMinor,
        attachmentId: dto.attachmentId,
        note: dto.note?.trim(),
        createdById: userId,
      },
      include: { attachment: true },
    });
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
              ],
            }
          : {}),
      },
      include: { attachment: true },
      orderBy: { createdAt: 'desc' },
    });

    if (materials.length === 0) return [];

    const sums = await this.prisma.stockMovement.groupBy({
      by: ['materialId'],
      where: { materialId: { in: materials.map((m) => m.id) } },
      _sum: { quantity: true },
    });
    const stockMap = new Map(
      sums.map((s) => [s.materialId, Number(s._sum.quantity ?? 0)]),
    );

    return materials.map((m) => ({
      ...m,
      currentStock: stockMap.get(m.id) ?? 0,
    }));
  }

  async findOne(id: string) {
    const material = await this.prisma.material.findFirst({
      where: { id, deletedAt: null },
      include: {
        attachment: true,
        movements: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    if (!material) throw new NotFoundException('Material not found');

    const agg = await this.prisma.stockMovement.aggregate({
      where: { materialId: id },
      _sum: { quantity: true },
    });

    return {
      ...material,
      currentStock: Number(agg._sum.quantity ?? 0),
    };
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

      const agg = await tx.stockMovement.aggregate({
        where: { materialId },
        _sum: { quantity: true },
      });
      const currentStock = Number(agg._sum.quantity ?? 0);
      const nextStock = currentStock + signedQty;

      if (nextStock < 0) {
        throw new BadRequestException(
          `Insufficient stock. Available: ${currentStock} ${material.unit}`,
        );
      }

      const movement = await tx.stockMovement.create({
        data: {
          materialId,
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

  private normalizeClothColors(
    clothColors?: string[] | null,
    clothColor?: string | null,
  ): { clothColors: string[]; clothColor: string | null } {
    const raw = [...(clothColors ?? []), ...(clothColor ? [clothColor] : [])];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of raw) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    }
    return {
      clothColors: result,
      clothColor: result[0] ?? null,
    };
  }

  private normalizeBreakdowns(
    kind: MaterialKind,
    breakdowns?: Array<{
      color: string;
      size?: string | null;
      clothColor?: string | null;
      clothColors?: string[] | null;
      qtyPerPiece?: number | null;
      quantity?: number;
      attachmentId?: string | null;
    }>,
  ) {
    if (!breakdowns?.length) return [];
    return breakdowns.map((b) => {
      const color = b.color.trim();
      const size = b.size?.trim() || null;
      const clothColor = b.clothColor?.trim() || null;
      if (!color) {
        throw new BadRequestException('Color is required in breakdown');
      }
      if (kind === MaterialKind.FABRIC) {
        if (!size) {
          throw new BadRequestException(
            'Size is required for fabric breakdown',
          );
        }
        const qty = Number(b.quantity ?? 0);
        if (qty <= 0) {
          throw new BadRequestException('Quantity must be greater than zero');
        }
        return {
          color,
          size,
          clothColor: null,
          qtyPerPiece: null,
          quantity: new Prisma.Decimal(qty),
          attachmentId: b.attachmentId ?? null,
        };
      }

      // ACCESSORY: quantity per garment piece
      const perPiece = Number(b.qtyPerPiece ?? b.quantity ?? 0);
      if (perPiece <= 0) {
        throw new BadRequestException(
          'Quantity per piece must be greater than zero',
        );
      }

      const normalizedCloth = this.normalizeClothColors(
        b.clothColors,
        b.clothColor,
      );

      return {
        color,
        size: null,
        clothColor: normalizedCloth.clothColor,
        clothColors: normalizedCloth.clothColors,
        qtyPerPiece: new Prisma.Decimal(perPiece),
        quantity: new Prisma.Decimal(0), // computed by recalculateOrderAccessories
        attachmentId: b.attachmentId ?? null,
      };
    });
  }

  private async markStepStarted(
    tx: Prisma.TransactionClient,
    orderId: string,
    stepType: OrderStepType,
  ) {
    const step = await tx.orderStep.findUnique({
      where: { orderId_type: { orderId, type: stepType } },
      select: { id: true, status: true, startedAt: true },
    });
    if (!step) return;
    if (
      step.status === OrderStepStatus.DONE ||
      step.status === OrderStepStatus.SKIPPED
    ) {
      return;
    }
    if (step.status !== OrderStepStatus.IN_PROGRESS || !step.startedAt) {
      await tx.orderStep.update({
        where: { id: step.id },
        data: {
          status: OrderStepStatus.IN_PROGRESS,
          startedAt: step.startedAt ?? new Date(),
          version: { increment: 1 },
        },
      });
    }
  }

  private async recalculateOrderAccessories(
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

        // ⚡ Sum pieces across all linked cloth colors (supports multiple).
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

        if (Number(b.quantity) !== needed) {
          await tx.orderMaterialBreakdown.update({
            where: { id: b.id },
            data: { quantity: new Prisma.Decimal(needed) },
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

  private async syncAccessoryFittingStep(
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

    if (dto.kind === MaterialKind.FABRIC && initialQty <= 0) {
      throw new BadRequestException('Total quantity must be greater than zero');
    }

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, deletedAt: null },
        select: { id: true },
      });
      if (!order) throw new NotFoundException('Order not found');

      let unit = dto.unit?.trim();
      let materialRecord: { name: string; unit: string } | null = null;

      if (dto.materialId) {
        const material = await tx.material.findFirst({
          where: { id: dto.materialId, deletedAt: null },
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
      });

      await this.recalculateOrderAccessories(tx, orderId);
      if (dto.kind === MaterialKind.FABRIC) {
        await this.syncOrderLinesFromFabrics(tx, orderId);
      }

      // ⚡ Auto-start the CLOTH or ACCESSORIES step
      await this.markStepStarted(
        tx,
        orderId,
        dto.kind === MaterialKind.FABRIC
          ? OrderStepType.CLOTH
          : OrderStepType.ACCESSORIES,
      );

      const finalItem = await tx.orderMaterial.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          material: true,
          customAttachment: true,
          breakdowns: { include: { attachment: true } },
        },
      });

      const deductQty = Number(finalItem.quantity);
      if (
        dto.materialId &&
        materialRecord &&
        dto.deductFromStock !== false &&
        deductQty > 0
      ) {
        const agg = await tx.stockMovement.aggregate({
          where: { materialId: dto.materialId },
          _sum: { quantity: true },
        });
        const currentStock = Number(agg._sum.quantity ?? 0);
        if (currentStock - deductQty < 0) {
          throw new BadRequestException(
            `Insufficient stock for ${materialRecord.name}. Available: ${currentStock} ${materialRecord.unit}`,
          );
        }

        await tx.stockMovement.create({
          data: {
            materialId: dto.materialId,
            type: StockMovementType.OUT,
            quantity: new Prisma.Decimal(-deductQty),
            orderId,
            note: dto.note?.trim() ?? 'Reserved for order',
            createdById: userId,
          },
        });
      }

      return finalItem;
    });
  }

  listOrderMaterials(orderId: string, kind?: MaterialKind) {
    return this.prisma.orderMaterial.findMany({
      where: {
        orderId,
        deletedAt: null,
        ...(kind ? { kind } : {}),
      },
      include: {
        material: { include: { attachment: true } },
        customAttachment: true,
        breakdowns: { include: { attachment: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateOrderMaterial(
    orderId: string,
    id: string,
    dto: UpdateOrderMaterialDto,
  ) {
    const existing = await this.prisma.orderMaterial.findFirst({
      where: { id, orderId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Order material not found');

    const hasBreakdowns = dto.breakdowns !== undefined;
    const breakdowns = hasBreakdowns
      ? this.normalizeBreakdowns(existing.kind, dto.breakdowns)
      : undefined;

    const totalQty =
      existing.kind === MaterialKind.FABRIC &&
      breakdowns &&
      breakdowns.length > 0
        ? breakdowns.reduce((sum, b) => sum + Number(b.quantity), 0)
        : dto.quantity !== undefined
          ? Number(dto.quantity)
          : undefined;

    return this.prisma.$transaction(async (tx) => {
      if (hasBreakdowns) {
        await tx.orderMaterialBreakdown.deleteMany({
          where: { orderMaterialId: id },
        });
      }

      await tx.orderMaterial.update({
        where: { id },
        data: {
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
        await this.syncOrderLinesFromFabrics(tx, orderId);
      }

      // ⚡ Auto-start the CLOTH or ACCESSORIES step
      await this.markStepStarted(
        tx,
        orderId,
        existing.kind === MaterialKind.FABRIC
          ? OrderStepType.CLOTH
          : OrderStepType.ACCESSORIES,
      );

      return tx.orderMaterial.findUniqueOrThrow({
        where: { id },
        include: {
          material: { include: { attachment: true } },
          customAttachment: true,
          breakdowns: { include: { attachment: true } },
        },
      });
    });
  }

  async deleteOrderMaterial(orderId: string, id: string) {
    const existing = await this.prisma.orderMaterial.findFirst({
      where: { id, orderId, deletedAt: null },
      select: { id: true, kind: true },
    });
    if (!existing) throw new NotFoundException('Order material not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.orderMaterial.update({
        where: { id },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });

      if (existing.kind === MaterialKind.FABRIC) {
        const remainingFabrics = await tx.orderMaterial.findMany({
          where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
          include: { breakdowns: { select: { color: true } } },
        });
        const remainingColors = new Set(
          remainingFabrics.flatMap((f) =>
            f.breakdowns.map((b) => b.color.trim().toLowerCase()),
          ),
        );

        const accBreakdowns = await tx.orderMaterialBreakdown.findMany({
          where: {
            orderMaterial: {
              orderId,
              kind: MaterialKind.ACCESSORY,
              deletedAt: null,
            },
          },
          select: {
            id: true,
            clothColor: true,
            clothColors: true,
          },
        });

        // ⚡ Filter each breakdown's clothColors/clothColor down to colors that
        // still exist in the remaining fabrics. If nothing is left, clear it.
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
            if (!remainingColors.has(key)) continue;
            if (seen.has(key)) continue;
            seen.add(key);
            kept.push(trimmed);
          }

          const nextPrimary = kept[0] ?? null;
          const nextArray = kept;

          const changed =
            (b.clothColor ?? null) !== nextPrimary ||
            (b.clothColors ?? []).join('\0') !== nextArray.join('\0');

          if (changed) {
            await tx.orderMaterialBreakdown.update({
              where: { id: b.id },
              data: {
                clothColor: nextPrimary,
                clothColors: nextArray,
              },
            });
          }
        }
      }

      await this.recalculateOrderAccessories(tx, orderId);
      if (existing.kind === MaterialKind.FABRIC) {
        await this.syncOrderLinesFromFabrics(tx, orderId);
      }
    });
    return { deleted: true };
  }

  async updateBreakdownLink(
    orderId: string,
    breakdownId: string,
    dto: UpdateBreakdownLinkDto,
  ) {
    const breakdown = await this.prisma.orderMaterialBreakdown.findFirst({
      where: {
        id: breakdownId,
        orderMaterial: { orderId, deletedAt: null },
      },
      select: { id: true },
    });
    if (!breakdown) throw new NotFoundException('Breakdown not found');

    const normalized = this.normalizeClothColors(
      dto.clothColors,
      dto.clothColor,
    );

    return this.prisma.$transaction(async (tx) => {
      await tx.orderMaterialBreakdown.update({
        where: { id: breakdownId },
        data: {
          clothColors: normalized.clothColors,
          clothColor: normalized.clothColor,
        },
      });

      await this.markStepStarted(tx, orderId, OrderStepType.ACCESSORIES);
      await this.recalculateOrderAccessories(tx, orderId);

      return tx.orderMaterialBreakdown.findUniqueOrThrow({
        where: { id: breakdownId },
        include: { attachment: true },
      });
    });
  }

  async updateColorImage(
    orderId: string,
    orderMaterialId: string,
    dto: UpdateColorImageDto,
  ) {
    const om = await this.prisma.orderMaterial.findFirst({
      where: { id: orderMaterialId, orderId, deletedAt: null },
      select: { id: true },
    });
    if (!om) throw new NotFoundException('Order material not found');

    await this.prisma.orderMaterialBreakdown.updateMany({
      where: {
        orderMaterialId,
        color: { equals: dto.color.trim(), mode: 'insensitive' },
      },
      data: { attachmentId: dto.attachmentId ?? null },
    });

    return { updated: true };
  }
}
