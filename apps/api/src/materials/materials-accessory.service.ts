import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UpdateColorImageDto } from './dto/update-color-image.dto';
import {
  AccessoryPrepStatus,
  CreateAccessoryPrepDto,
} from './dto/create-accessory-prep.dto';
import { MaterialKind, Prisma, StockMovementType } from '@prisma/client';
import { MaterialsOrderMaterialsService } from './materials-order-materials.service';

export class MaterialsAccessoryService extends MaterialsOrderMaterialsService {
  async createAccessoryPrep(dto: CreateAccessoryPrepDto, userId: string) {
    const cleanName = dto.name.trim();
    const cleanUnit = dto.unit.trim();
    const cleanNote = dto.note?.trim() || null;
    const processLabel = dto.processName?.trim() || 'تجهيز إكسسوار';

    if (!cleanName || !cleanUnit) {
      throw new BadRequestException('اسم الإكسسوار والوحدة مطلوبان');
    }

    const movementNote = `مكتمل من عملية (${processLabel})${cleanNote ? ` — ${cleanNote}` : ''}`;

    return this.prisma.$transaction(async (tx) => {
      const existingMaterial = await tx.material.findFirst({
        where: {
          kind: MaterialKind.ACCESSORY,
          name: { equals: cleanName, mode: 'insensitive' },
          deletedAt: null,
        },
        select: {
          id: true,
          variants: {
            where: { deletedAt: null },
            select: { id: true, color: true, attachmentId: true },
          },
        },
      });

      const materialId = existingMaterial
        ? existingMaterial.id
        : (
            await tx.material.create({
              data: {
                kind: MaterialKind.ACCESSORY,
                name: cleanName,
                unit: cleanUnit,
                supplier: dto.supplier?.trim() || null,
                note: cleanNote,
                createdById: userId,
              },
              select: { id: true },
            })
          ).id;

      // O(1) lookup by lowercased color
      const existingByColor = new Map<
        string,
        { id: string; attachmentId: string | null }
      >();
      if (existingMaterial) {
        for (const ev of existingMaterial.variants) {
          existingByColor.set(ev.color.trim().toLowerCase(), {
            id: ev.id,
            attachmentId: ev.attachmentId,
          });
        }
      }

      // Compute all creates, attachment backfills, and movements in memory first
      const newVariantsByColor = new Map<
        string,
        {
          materialId: string;
          color: string;
          unitCostMinor: number | null;
          attachmentId: string | null;
        }
      >();
      const attachmentUpdates = new Map<string, string>();
      const pendingMovements: Array<{ colorKey: string; quantity: number }> =
        [];

      for (const v of dto.variants) {
        const cleanColor = v.color.trim();
        if (!cleanColor) {
          throw new BadRequestException('لون الإكسسوار مطلوب');
        }
        const colorKey = cleanColor.toLowerCase();

        const existing = existingByColor.get(colorKey);
        if (existing) {
          if (v.attachmentId && !existing.attachmentId) {
            existing.attachmentId = v.attachmentId;
            attachmentUpdates.set(existing.id, v.attachmentId);
          }
        } else {
          const queued = newVariantsByColor.get(colorKey);
          if (!queued) {
            newVariantsByColor.set(colorKey, {
              materialId,
              color: cleanColor,
              unitCostMinor: v.unitCostMinor ?? null,
              attachmentId: v.attachmentId ?? null,
            });
          } else if (v.attachmentId && !queued.attachmentId) {
            queued.attachmentId = v.attachmentId;
          }
        }

        if (v.status === AccessoryPrepStatus.COMPLETED && v.quantity > 0) {
          pendingMovements.push({ colorKey, quantity: v.quantity });
        }
      }

      // 1 batch insert for all new variants
      if (newVariantsByColor.size > 0) {
        const createdVariants = await tx.materialVariant.createManyAndReturn({
          data: [...newVariantsByColor.values()],
          select: { id: true, color: true, attachmentId: true },
        });
        for (const cv of createdVariants) {
          existingByColor.set(cv.color.trim().toLowerCase(), {
            id: cv.id,
            attachmentId: cv.attachmentId,
          });
        }
      }

      // Only runs for existing variants missing an image
      for (const [variantId, attachmentId] of attachmentUpdates) {
        await tx.materialVariant.update({
          where: { id: variantId },
          data: { attachmentId },
        });
      }

      // 1 batch insert for all completed stock movements
      if (pendingMovements.length > 0) {
        await tx.stockMovement.createMany({
          data: pendingMovements.map((m) => ({
            materialId,
            variantId: existingByColor.get(m.colorKey)!.id,
            type: StockMovementType.IN,
            quantity: new Prisma.Decimal(m.quantity),
            note: movementNote,
            createdById: userId,
          })),
        });
      }

      const updated = await this.findOneInTx(tx, materialId);
      return {
        material: updated,
        movedToWarehouseCount: pendingMovements.length,
      };
    });
  }

  async updateColorImage(
    orderId: string,
    orderMaterialId: string,
    dto: UpdateColorImageDto,
  ) {
    const cleanColor = dto.color.trim();
    if (!cleanColor) {
      throw new BadRequestException('Color is required');
    }

    const om = await this.prisma.orderMaterial.findFirst({
      where: { id: orderMaterialId, orderId, deletedAt: null },
      select: { id: true },
    });
    if (!om) throw new NotFoundException('Order material not found');

    const result = await this.prisma.orderMaterialBreakdown.updateMany({
      where: {
        orderMaterialId,
        color: { equals: cleanColor, mode: 'insensitive' },
      },
      data: { attachmentId: dto.attachmentId ?? null },
    });

    if (result.count === 0) {
      throw new NotFoundException(
        `Color "${cleanColor}" not found for this order material`,
      );
    }

    return { updated: true, count: result.count };
  }
}
