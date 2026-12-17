import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { CreateMovementDto } from './dto/create-movement.dto';
import { AddOrderMaterialDto } from './dto/add-order-material.dto';
import { UpdateOrderMaterialDto } from './dto/update-order-material.dto';
import { UpdateBreakdownLinkDto } from './dto/update-breakdown-link.dto';
import { UpdateColorImageDto } from './dto/update-color-image.dto';
import {
  AccessoryPrepStatus,
  CreateAccessoryPrepDto,
} from './dto/create-accessory-prep.dto';
import { syncStepCompletion } from '../orders/order-step-auto-complete';
import { CreateMaterialAdjustmentDto } from './dto/create-adjustment.dto';
import {
  AccessoryPrepSourcePool,
  MaterialKind,
  OrderStepStatus,
  OrderStepType,
  Prisma,
  StockMovementType,
  WorkshopLedgerEntryType,
} from '@prisma/client';
import { RecordAccessoryReadyDto } from './dto/record-accessory-ready.dto';
import { CreateAccessoryPrepBatchDto } from './dto/create-accessory-prep-batch.dto';
import { ReceiveAccessoryPrepBatchDto } from './dto/receive-accessory-prep-batch.dto';
import { SetAccessoryPrepStatusDto } from './dto/set-accessory-prep-status.dto';

@Injectable()
export class MaterialsService {
  constructor(private readonly prisma: PrismaService) {}

  async syncAllOrderQuantities(orderId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, deletedAt: null },
        select: { id: true },
      });
      if (!order) throw new NotFoundException('الطلب غير موجود');

      await this.recalculateOrderAccessories(tx, orderId);
      await this.syncOrderLinesFromFabrics(tx, orderId, userId);

      return { synced: true };
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────

  private withAttachmentUrl<T extends { key: string } | null | undefined>(
    att: T,
  ) {
    if (!att) return null;
    return { ...att, url: `/uploads/${att.key}` };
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

  private validateUniqueColorNumbers(
    items: Array<{ color: string; colorNum?: number | null }>,
  ): Map<string, number | null> {
    const numByColor = new Map<string, number | null>();
    const colorByNum = new Map<number, string>();

    for (const item of items) {
      const cleanColor = item.color.trim();
      if (!cleanColor) continue;
      const cKey = cleanColor.toLowerCase();

      const rawNum =
        item.colorNum != null && Number(item.colorNum) > 0
          ? Math.round(Number(item.colorNum))
          : null;

      if (rawNum !== null) {
        const existingColor = colorByNum.get(rawNum);
        if (existingColor && existingColor !== cKey) {
          throw new BadRequestException(
            `رقم اللون (${rawNum}) مستخدم للون آخر مسبقاً. يجب أن يكون رقم كل لون فريداً`,
          );
        }
        colorByNum.set(rawNum, cKey);
      }

      const prevForColor = numByColor.get(cKey);
      if (prevForColor !== undefined && prevForColor !== rawNum) {
        throw new BadRequestException(
          `اللون "${cleanColor}" يجب أن يحمل نفس رقم اللون في جميع قياساته`,
        );
      }
      numByColor.set(cKey, rawNum);
    }

    return numByColor;
  }

  private async syncOrderLinesFromFabrics(
    tx: Prisma.TransactionClient,
    orderId: string,
    userId: string,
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
      const upsertedLine = await tx.orderLine.upsert({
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

      await this.clampOrderLineToOrderedQty(
        tx,
        orderId,
        upsertedLine.id,
        line.orderedQty,
        userId,
      );
    }

    const existingLines = await tx.orderLine.findMany({
      where: { orderId },
      select: { id: true, color: true, size: true },
    });

    const staleIds = existingLines
      .filter((l) => !desired.has(`${l.color.trim()}\0${l.size.trim()}`))
      .map((l) => l.id);

    if (staleIds.length > 0) {
      const staleBatches = await tx.workshopBatch.findMany({
        where: { orderLineId: { in: staleIds } },
        select: { id: true },
      });
      const staleBatchIds = staleBatches.map((b) => b.id);

      if (staleBatchIds.length > 0) {
        await tx.workshopLedgerEntry.deleteMany({
          where: { batchId: { in: staleBatchIds } },
        });
        await tx.workshopBatchReceipt.deleteMany({
          where: { batchId: { in: staleBatchIds } },
        });
        await tx.workshopBatch.deleteMany({
          where: { id: { in: staleBatchIds } },
        });
      }

      await Promise.all([
        tx.workshopTransfer.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.cuttingRecord.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.hold.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.ironingRecord.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.packagingRecord.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.accessoryFittingRecord.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.qualityCheck.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.deliveryItem.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
        tx.returnItem.deleteMany({
          where: { orderLineId: { in: staleIds } },
        }),
      ]);

      await tx.orderLine.deleteMany({
        where: { id: { in: staleIds } },
      });
    }

    // If no fabric lines remain, reset downstream steps back to NOT_STARTED
    if (desired.size === 0) {
      await tx.orderStep.updateMany({
        where: {
          orderId,
          type: {
            in: [
              OrderStepType.CUTTING,
              OrderStepType.WORKSHOP,
              OrderStepType.IRONING,
              OrderStepType.ACCESSORY_FITTING,
              OrderStepType.FINAL_CHECK,
              OrderStepType.DELIVERY,
            ],
          },
          status: { not: OrderStepStatus.SKIPPED },
        },
        data: {
          status: OrderStepStatus.NOT_STARTED,
          startedAt: null,
          doneAt: null,
          version: { increment: 1 },
        },
      });
    } else {
      for (const st of [
        'CUTTING',
        'WORKSHOP',
        'IRONING',
        'ACCESSORY_FITTING',
        'FINAL_CHECK',
        'DELIVERY',
      ] as const) {
        await syncStepCompletion(tx, orderId, st);
      }
    }
  }

  private async clampWorkshopSection(
    tx: Prisma.TransactionClient,
    orderLineId: string,
    section: 'SEWING' | 'BUTTONHOLES',
    maxSentQty: number,
    userId: string,
  ) {
    const batches = await tx.workshopBatch.findMany({
      where: { orderLineId, section },
      include: {
        receipts: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalSent = batches.reduce((sum, batch) => sum + batch.sentQty, 0);
    let excessSent = totalSent - maxSentQty;

    for (const batch of batches) {
      if (excessSent <= 0) break;

      const reduceSent = Math.min(batch.sentQty, excessSent);
      const nextSentQty = batch.sentQty - reduceSent;
      excessSent -= reduceSent;

      const batchReceived = batch.receipts.reduce(
        (sum, receipt) => sum + receipt.quantity,
        0,
      );
      let excessReceipts = Math.max(0, batchReceived - nextSentQty);
      let trimmedReceiptPieces = 0;

      for (const receipt of batch.receipts) {
        if (excessReceipts <= 0) break;
        const reduceReceipt = Math.min(receipt.quantity, excessReceipts);
        const nextReceiptQty = receipt.quantity - reduceReceipt;
        excessReceipts -= reduceReceipt;
        trimmedReceiptPieces += reduceReceipt;

        if (nextReceiptQty <= 0) {
          await tx.workshopBatchReceipt.delete({
            where: { id: receipt.id },
          });
        } else {
          await tx.workshopBatchReceipt.update({
            where: { id: receipt.id },
            data: { quantity: nextReceiptQty },
          });
        }
      }

      if (nextSentQty <= 0) {
        await tx.workshopLedgerEntry.deleteMany({
          where: { batchId: batch.id },
        });
        await tx.workshopBatch.delete({
          where: { id: batch.id },
        });
      } else {
        await tx.workshopBatch.update({
          where: { id: batch.id },
          data: {
            sentQty: nextSentQty,
            version: { increment: 1 },
          },
        });

        if (trimmedReceiptPieces > 0 && batch.ratePerPieceMinor > 0) {
          await tx.workshopLedgerEntry.create({
            data: {
              workshopId: batch.workshopId,
              type: WorkshopLedgerEntryType.ADJUST,
              amountMinor: -(trimmedReceiptPieces * batch.ratePerPieceMinor),
              batchId: batch.id,
              note: 'تعديل تلقائي بعد تخفيض كمية القماش',
              createdById: userId,
            },
          });
        }
      }
    }
  }

  private async clampOrderLineToOrderedQty(
    tx: Prisma.TransactionClient,
    orderId: string,
    orderLineId: string,
    newOrderedQty: number,
    userId: string,
  ) {
    const cutAgg = await tx.cuttingRecord.aggregate({
      where: { orderLineId },
      _sum: { quantity: true },
    });
    const currentCutQty = cutAgg._sum.quantity ?? 0;
    if (currentCutQty > newOrderedQty) {
      await tx.cuttingRecord.create({
        data: {
          orderLineId,
          quantity: newOrderedQty - currentCutQty,
          note: 'تعديل تلقائي بعد تخفيض كمية القماش',
          createdById: userId,
        },
      });
    }

    await this.clampWorkshopSection(
      tx,
      orderLineId,
      'SEWING',
      newOrderedQty,
      userId,
    );
    await this.clampWorkshopSection(
      tx,
      orderLineId,
      'BUTTONHOLES',
      newOrderedQty,
      userId,
    );

    const [sewingRecAgg, buttonholesRecAgg, transfers] = await Promise.all([
      tx.workshopBatchReceipt.aggregate({
        where: { batch: { orderLineId, section: 'SEWING' } },
        _sum: { quantity: true },
      }),
      tx.workshopBatchReceipt.aggregate({
        where: { batch: { orderLineId, section: 'BUTTONHOLES' } },
        _sum: { quantity: true },
      }),
      tx.workshopTransfer.findMany({
        where: { orderLineId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const sewingReceived = sewingRecAgg._sum.quantity ?? 0;
    const buttonholesReceived = buttonholesRecAgg._sum.quantity ?? 0;
    const nextStepTransfers = transfers.filter(
      (transfer) => transfer.toTarget === 'NEXT_STEP',
    );
    const totalNextStep = nextStepTransfers.reduce(
      (sum, transfer) => sum + transfer.quantity,
      0,
    );
    const sewingNextStep = nextStepTransfers
      .filter((transfer) => transfer.fromSection === 'SEWING')
      .reduce((sum, transfer) => sum + transfer.quantity, 0);
    const bhNextStep = nextStepTransfers
      .filter((transfer) => transfer.fromSection === 'BUTTONHOLES')
      .reduce((sum, transfer) => sum + transfer.quantity, 0);

    let excessTotalNext = Math.max(0, totalNextStep - newOrderedQty);
    let excessSewingNext = Math.max(0, sewingNextStep - sewingReceived);
    let excessBhNext = Math.max(0, bhNextStep - buttonholesReceived);

    const remainingTransferQty = new Map(
      transfers.map((transfer) => [transfer.id, transfer.quantity]),
    );

    for (const transfer of nextStepTransfers) {
      const current = remainingTransferQty.get(transfer.id) ?? 0;
      const sectionExcess =
        transfer.fromSection === 'SEWING'
          ? excessSewingNext
          : excessBhNext;
      const neededReduction = Math.max(excessTotalNext, sectionExcess);
      if (neededReduction <= 0 || current <= 0) continue;

      const reduceBy = Math.min(current, neededReduction);
      remainingTransferQty.set(transfer.id, current - reduceBy);
      excessTotalNext = Math.max(0, excessTotalNext - reduceBy);
      if (transfer.fromSection === 'SEWING') {
        excessSewingNext = Math.max(0, excessSewingNext - reduceBy);
      } else {
        excessBhNext = Math.max(0, excessBhNext - reduceBy);
      }
    }

    const finalSewingNext = nextStepTransfers
      .filter((transfer) => transfer.fromSection === 'SEWING')
      .reduce(
        (sum, transfer) =>
          sum + (remainingTransferQty.get(transfer.id) ?? 0),
        0,
      );
    const finalBhNext = nextStepTransfers
      .filter((transfer) => transfer.fromSection === 'BUTTONHOLES')
      .reduce(
        (sum, transfer) =>
          sum + (remainingTransferQty.get(transfer.id) ?? 0),
        0,
      );

    const maxSewingReadyOut = Math.max(
      0,
      sewingReceived - finalSewingNext,
    );
    const maxBhReadyOut = Math.max(0, buttonholesReceived - finalBhNext);

    for (const section of ['SEWING', 'BUTTONHOLES'] as const) {
      const readyOutTransfers = transfers.filter(
        (transfer) =>
          transfer.fromSection === section &&
          transfer.fromPool === 'READY' &&
          transfer.toTarget !== 'NEXT_STEP',
      );
      let excessReadyOut = readyOutTransfers.reduce(
        (sum, transfer) =>
          sum + (remainingTransferQty.get(transfer.id) ?? 0),
        0,
      );
      excessReadyOut -=
        section === 'SEWING' ? maxSewingReadyOut : maxBhReadyOut;
      excessReadyOut = Math.max(0, excessReadyOut);

      for (const transfer of readyOutTransfers) {
        if (excessReadyOut <= 0) break;
        const current = remainingTransferQty.get(transfer.id) ?? 0;
        const reduceBy = Math.min(current, excessReadyOut);
        remainingTransferQty.set(transfer.id, current - reduceBy);
        excessReadyOut -= reduceBy;
      }
    }

    for (const section of ['SEWING', 'BUTTONHOLES'] as const) {
      const availableTransfers = transfers.filter(
        (transfer) =>
          transfer.fromSection === section &&
          transfer.fromPool === 'AVAILABLE',
      );
      let excessAvailable = availableTransfers.reduce(
        (sum, transfer) =>
          sum + (remainingTransferQty.get(transfer.id) ?? 0),
        0,
      );
      excessAvailable = Math.max(0, excessAvailable - newOrderedQty);

      for (const transfer of availableTransfers) {
        if (excessAvailable <= 0) break;
        const current = remainingTransferQty.get(transfer.id) ?? 0;
        const reduceBy = Math.min(current, excessAvailable);
        remainingTransferQty.set(transfer.id, current - reduceBy);
        excessAvailable -= reduceBy;
      }
    }

    for (const transfer of transfers) {
      const nextQty =
        remainingTransferQty.get(transfer.id) ?? transfer.quantity;
      if (nextQty === transfer.quantity) continue;
      if (nextQty <= 0) {
        await tx.workshopTransfer.delete({ where: { id: transfer.id } });
      } else {
        await tx.workshopTransfer.update({
          where: { id: transfer.id },
          data: { quantity: nextQty },
        });
      }
    }

    const bhTransferredIn = transfers
      .filter((transfer) => transfer.toTarget === 'BUTTONHOLES')
      .reduce(
        (sum, transfer) =>
          sum + (remainingTransferQty.get(transfer.id) ?? 0),
        0,
      );
    await this.clampWorkshopSection(
      tx,
      orderLineId,
      'BUTTONHOLES',
      Math.min(newOrderedQty, bhTransferredIn),
      userId,
    );

    const steps = await tx.orderStep.findMany({
      where: { orderId },
      select: { type: true, status: true },
    });
    const isStepSkipped = (type: OrderStepType) =>
      steps.find((step) => step.type === type)?.status ===
      OrderStepStatus.SKIPPED;

    const finalWorkshopOutput = nextStepTransfers.reduce(
      (sum, transfer) =>
        sum + (remainingTransferQty.get(transfer.id) ?? 0),
      0,
    );
    const maxStageOutput = isStepSkipped(OrderStepType.WORKSHOP)
      ? newOrderedQty
      : Math.min(newOrderedQty, finalWorkshopOutput);

    const trimRecords = async <T extends { id: string; quantity: number }>(
      rows: T[],
      maxAllowed: number,
      onUpdate: (id: string, quantity: number) => Promise<unknown>,
      onDelete: (id: string) => Promise<unknown>,
    ) => {
      const total = rows.reduce((sum, row) => sum + row.quantity, 0);
      let excess = total - maxAllowed;
      for (const row of rows) {
        if (excess <= 0) break;
        const reduceBy = Math.min(row.quantity, excess);
        const nextQuantity = row.quantity - reduceBy;
        excess -= reduceBy;
        if (nextQuantity <= 0) {
          await onDelete(row.id);
        } else {
          await onUpdate(row.id, nextQuantity);
        }
      }
      return Math.min(total, maxAllowed);
    };

    const [ironingRows, packagingRows, fittingRows] = await Promise.all([
      tx.ironingRecord.findMany({
        where: { orderLineId },
        orderBy: { createdAt: 'desc' },
      }),
      tx.packagingRecord.findMany({
        where: { orderLineId },
        orderBy: { createdAt: 'desc' },
      }),
      tx.accessoryFittingRecord.findMany({
        where: { orderLineId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const finalIroned = await trimRecords(
      ironingRows,
      maxStageOutput,
      (id, quantity) =>
        tx.ironingRecord.update({ where: { id }, data: { quantity } }),
      (id) => tx.ironingRecord.delete({ where: { id } }),
    );
    const finalPackaged = await trimRecords(
      packagingRows,
      maxStageOutput,
      (id, quantity) =>
        tx.packagingRecord.update({ where: { id }, data: { quantity } }),
      (id) => tx.packagingRecord.delete({ where: { id } }),
    );
    const finalFitted = await trimRecords(
      fittingRows,
      maxStageOutput,
      (id, quantity) =>
        tx.accessoryFittingRecord.update({
          where: { id },
          data: { quantity },
        }),
      (id) => tx.accessoryFittingRecord.delete({ where: { id } }),
    );

    const qcGates: number[] = [];
    if (!isStepSkipped(OrderStepType.IRONING)) {
      qcGates.push(Math.max(finalIroned, finalPackaged));
    }
    if (!isStepSkipped(OrderStepType.ACCESSORY_FITTING)) {
      qcGates.push(finalFitted);
    }
    const maxReadyForQc =
      qcGates.length > 0 ? Math.min(...qcGates) : maxStageOutput;

    const qcRows = await tx.qualityCheck.findMany({
      where: { orderLineId },
      orderBy: { createdAt: 'desc' },
    });
    const totalQc = qcRows.reduce(
      (sum, qualityCheck) =>
        sum + qualityCheck.passedQty + qualityCheck.rejectedQty,
      0,
    );
    let excessQc = totalQc - maxReadyForQc;
    let finalQcPassed = qcRows.reduce(
      (sum, qualityCheck) => sum + qualityCheck.passedQty,
      0,
    );

    for (const qualityCheck of qcRows) {
      if (excessQc <= 0) break;
      const rowTotal =
        qualityCheck.passedQty + qualityCheck.rejectedQty;
      const reduceBy = Math.min(rowTotal, excessQc);
      excessQc -= reduceBy;

      const reduceRejected = Math.min(
        qualityCheck.rejectedQty,
        reduceBy,
      );
      const reducePassed = reduceBy - reduceRejected;
      const nextRejected =
        qualityCheck.rejectedQty - reduceRejected;
      const nextPassed = qualityCheck.passedQty - reducePassed;
      finalQcPassed -= reducePassed;

      if (nextPassed + nextRejected <= 0) {
        await tx.qualityCheck.delete({
          where: { id: qualityCheck.id },
        });
      } else {
        await tx.qualityCheck.update({
          where: { id: qualityCheck.id },
          data: { passedQty: nextPassed, rejectedQty: nextRejected },
        });
      }
    }

    const deliveryItems = await tx.deliveryItem.findMany({
      where: { orderLineId },
      include: { delivery: { select: { id: true, createdAt: true } } },
      orderBy: { delivery: { createdAt: 'desc' } },
    });
    const affectedDeliveryIds = new Set<string>();
    const finalDelivered = await trimRecords(
      deliveryItems,
      Math.max(0, finalQcPassed),
      (id, quantity) =>
        tx.deliveryItem.update({ where: { id }, data: { quantity } }),
      async (id) => {
        const found = deliveryItems.find((item) => item.id === id);
        if (found) affectedDeliveryIds.add(found.deliveryId);
        await tx.deliveryItem.delete({ where: { id } });
      },
    );
    for (const deliveryId of affectedDeliveryIds) {
      const left = await tx.deliveryItem.count({
        where: { deliveryId },
      });
      if (left === 0) {
        await tx.delivery.delete({ where: { id: deliveryId } });
      }
    }

    const returnItems = await tx.returnItem.findMany({
      where: { orderLineId },
      include: { return: { select: { id: true, createdAt: true } } },
      orderBy: { return: { createdAt: 'desc' } },
    });
    const affectedReturnIds = new Set<string>();
    await trimRecords(
      returnItems,
      Math.max(0, finalDelivered),
      (id, quantity) =>
        tx.returnItem.update({ where: { id }, data: { quantity } }),
      async (id) => {
        const found = returnItems.find((item) => item.id === id);
        if (found) affectedReturnIds.add(found.returnId);
        await tx.returnItem.delete({ where: { id } });
      },
    );
    for (const returnId of affectedReturnIds) {
      const left = await tx.returnItem.count({ where: { returnId } });
      if (left === 0) {
        await tx.return.delete({ where: { id: returnId } });
      }
    }

    await tx.hold.updateMany({
      where: {
        orderLineId,
        status: 'OPEN',
        quantity: { gt: newOrderedQty },
      },
      data: {
        quantity: newOrderedQty,
        version: { increment: 1 },
      },
    });
  }

  private normalizeBreakdowns(
    kind: MaterialKind,
    breakdowns?: Array<{
      color: string;
      colorNum?: number | null;
      size?: string | null;
      clothColor?: string | null;
      clothColors?: string[] | null;
      qtyPerPiece?: number | null;
      quantity?: number;
      attachmentId?: string | null;
      materialVariantId?: string | null;
      stockUsedQty?: number | null;
      width?: number | null;
      height?: number | null;
      edgeSpace?: number | null;
      pieceCount?: number | null;
    }>,
  ) {
    if (!breakdowns?.length) return [];
    if (kind === MaterialKind.FABRIC) {
      this.validateUniqueColorNumbers(breakdowns);
    }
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
        const perPiece =
          b.qtyPerPiece != null && Number(b.qtyPerPiece) > 0
            ? Math.round(Number(b.qtyPerPiece) * 1000) / 1000
            : null;
        const computedStockUsed =
          b.stockUsedQty != null
            ? Math.round(Number(b.stockUsedQty) * 1000) / 1000
            : perPiece != null
              ? Math.round(qty * perPiece * 1000) / 1000
              : null;

        return {
          color,
          colorNum:
            b.colorNum != null && Number(b.colorNum) > 0
              ? Math.round(Number(b.colorNum))
              : null,
          size,
          clothColor: null,
          qtyPerPiece: perPiece != null ? new Prisma.Decimal(perPiece) : null,
          quantity: new Prisma.Decimal(qty),
          attachmentId: b.attachmentId ?? null,
          materialVariantId: b.materialVariantId ?? null,
          stockUsedQty:
            computedStockUsed != null
              ? new Prisma.Decimal(computedStockUsed)
              : null,
          width:
            b.width != null && Number(b.width) > 0
              ? new Prisma.Decimal(b.width)
              : null,
          height:
            b.height != null && Number(b.height) > 0
              ? new Prisma.Decimal(b.height)
              : null,
          edgeSpace:
            b.edgeSpace != null && Number(b.edgeSpace) >= 0
              ? new Prisma.Decimal(b.edgeSpace)
              : null,
          pieceCount:
            b.pieceCount != null && Number(b.pieceCount) >= 0
              ? Math.round(Number(b.pieceCount))
              : null,
        };
      }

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

      const explicitUsed =
        b.stockUsedQty != null && Number(b.stockUsedQty) >= 0
          ? Math.round(Number(b.stockUsedQty) * 1000) / 1000
          : null;

      return {
        color,
        size: null,
        clothColor: normalizedCloth.clothColor,
        clothColors: normalizedCloth.clothColors,
        qtyPerPiece: new Prisma.Decimal(perPiece),
        quantity: new Prisma.Decimal(0),
        attachmentId: b.attachmentId ?? null,
        materialVariantId: b.materialVariantId ?? null,
        stockUsedQty:
          explicitUsed != null ? new Prisma.Decimal(explicitUsed) : null,
      };
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Order-level Accessory Preparation (تجهيز الإكسسوار)
  // ─────────────────────────────────────────────────────────────

  private prepKey(
    orderMaterialId: string,
    accessoryColor: string,
    clothColor?: string | null,
  ) {
    return `${orderMaterialId}\0${accessoryColor.trim().toLowerCase()}\0${(clothColor ?? '').trim().toLowerCase()}`;
  }

  async getOrderAccessoryPrep(orderId: string) {
    const round3 = (n: number) => Math.round(n * 1000) / 1000;

    const [fabrics, accessories, records, batches] = await Promise.all([
      this.prisma.orderMaterial.findMany({
        where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
        include: { breakdowns: { select: { color: true, quantity: true } } },
      }),
      this.prisma.orderMaterial.findMany({
        where: {
          orderId,
          kind: {
            in: [MaterialKind.ACCESSORY, MaterialKind.ACCESSORY_ASSEMBLY],
          },
          deletedAt: null,
        },
        include: {
          material: { select: { name: true, unit: true } },
          breakdowns: {
            include: { attachment: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.accessoryPrepRecord.findMany({
        where: { orderId, orderMaterial: { deletedAt: null } },
        include: { createdBy: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.accessoryPrepBatch.findMany({
        where: { orderId, orderMaterial: { deletedAt: null } },
        include: {
          workshop: { select: { id: true, name: true } },
          createdBy: { select: { fullName: true } },
          receipts: {
            include: { createdBy: { select: { fullName: true } } },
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
      attachment: ReturnType<MaterialsService['withAttachmentUrl']>;
    };

    const itemMap = new Map<string, PrepItemSeed>();

    for (const om of accessories) {
      const accessoryName = om.material?.name ?? om.customName ?? 'إكسسوار';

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
          neededQty: round3(Number(om.quantity)),
          qtyPerPiece: null,
          note: om.note?.trim() || null,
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
                ? round3(clothPieces * perPiece)
                : round3(Number(b.quantity) / linkedClothColors.length);

            const existing = itemMap.get(key);
            if (existing) {
              existing.neededQty = round3(existing.neededQty + neededForColor);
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
                note: om.note?.trim() || null,
                attachment: this.withAttachmentUrl(b.attachment),
              });
            }
          }
        } else {
          const key = this.prepKey(om.id, accColor, '');
          const existing = itemMap.get(key);
          const needed = round3(Number(b.quantity));
          if (existing) {
            existing.neededQty = round3(existing.neededQty + needed);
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
              note: om.note?.trim() || null,
              attachment: this.withAttachmentUrl(b.attachment),
            });
          }
        }
      }
    }

    const recordsByKey = new Map<string, typeof records>();
    for (const r of records) {
      const k = this.prepKey(r.orderMaterialId, r.accessoryColor, r.clothColor);
      const list = recordsByKey.get(k) ?? [];
      list.push(r);
      recordsByKey.set(k, list);
    }

    const batchesByKey = new Map<string, typeof batches>();
    for (const b of batches) {
      const k = this.prepKey(b.orderMaterialId, b.accessoryColor, b.clothColor);
      const list = batchesByKey.get(k) ?? [];
      list.push(b);
      batchesByKey.set(k, list);
    }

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
        const sentQty = round3(Number(b.sentQty));
        if (b.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
          sentFromNeedsFix += sentQty;
        } else {
          sentFromNotSent += sentQty;
        }

        const batchReady = round3(
          b.receipts.reduce((s, r) => s + Number(r.readyQty), 0),
        );
        const batchNeedsFix = round3(
          b.receipts.reduce((s, r) => s + Number(r.needsFixQty), 0),
        );
        const receivedTotal = round3(batchReady + batchNeedsFix);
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
          remainingQty: Math.max(0, round3(sentQty - receivedTotal)),
          ratePerPieceMinor: b.ratePerPieceMinor,
          note: b.note,
          createdByName: b.createdBy.fullName,
          createdAt: b.createdAt,
          receipts: b.receipts.map((r) => ({
            id: r.id,
            readyQty: round3(Number(r.readyQty)),
            needsFixQty: round3(Number(r.needsFixQty)),
            note: r.note,
            createdByName: r.createdBy.fullName,
            createdAt: r.createdAt,
          })),
        };
      });

      const totalSent = sentFromNotSent + sentFromNeedsFix;
      const totalReceived = receivedReady + receivedNeedsFix;

      const readyQty = round3(
        directReadyFromNotSent + directReadyFromNeedsFix + receivedReady,
      );
      const inPrepQty = Math.max(0, round3(totalSent - totalReceived));
      const needsFixQty = Math.max(
        0,
        round3(receivedNeedsFix - sentFromNeedsFix - directReadyFromNeedsFix),
      );
      const notSentQty = Math.max(
        0,
        round3(seed.neededQty - directReadyFromNotSent - sentFromNotSent),
      );

      return {
        ...seed,
        notSentQty,
        inPrepQty,
        readyQty,
        needsFixQty,
        records: itemRecords.map((r) => ({
          id: r.id,
          quantity: round3(Number(r.quantity)),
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
        neededQty: round3(items.reduce((s, i) => s + i.neededQty, 0)),
        notSentQty: round3(items.reduce((s, i) => s + i.notSentQty, 0)),
        inPrepQty: round3(items.reduce((s, i) => s + i.inPrepQty, 0)),
        readyQty: round3(items.reduce((s, i) => s + i.readyQty, 0)),
        needsFixQty: round3(items.reduce((s, i) => s + i.needsFixQty, 0)),
      },
      items,
    };
  }

  private async getCurrentNeedsFixQty(
    tx: Prisma.TransactionClient,
    orderId: string,
    orderMaterialId: string,
    accessoryColor: string,
    clothColor: string,
  ) {
    const [batches, directFixRecords] = await Promise.all([
      tx.accessoryPrepBatch.findMany({
        where: { orderId, orderMaterialId },
        include: { receipts: { select: { needsFixQty: true } } },
      }),
      tx.accessoryPrepRecord.findMany({
        where: {
          orderId,
          orderMaterialId,
          sourcePool: AccessoryPrepSourcePool.NEEDS_FIX,
        },
        select: { accessoryColor: true, clothColor: true, quantity: true },
      }),
    ]);

    const targetKey = this.prepKey(orderMaterialId, accessoryColor, clothColor);

    let receivedNeedsFix = 0;
    let resentFromNeedsFix = 0;
    for (const b of batches) {
      if (
        this.prepKey(b.orderMaterialId, b.accessoryColor, b.clothColor) !==
        targetKey
      ) {
        continue;
      }
      if (b.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
        resentFromNeedsFix += Number(b.sentQty);
      }
      for (const r of b.receipts) {
        receivedNeedsFix += Number(r.needsFixQty);
      }
    }

    let directFixed = 0;
    for (const r of directFixRecords) {
      if (
        this.prepKey(orderMaterialId, r.accessoryColor, r.clothColor) ===
        targetKey
      ) {
        directFixed += Number(r.quantity);
      }
    }

    return Math.max(
      0,
      Math.round((receivedNeedsFix - resentFromNeedsFix - directFixed) * 1000) /
        1000,
    );
  }

  async recordAccessoryReady(
    orderId: string,
    dto: RecordAccessoryReadyDto,
    userId: string,
  ) {
    const cleanAccColor = dto.accessoryColor.trim();
    const cleanClothColor = dto.clothColor?.trim() ?? '';
    const sourcePool = dto.sourcePool ?? AccessoryPrepSourcePool.NOT_SENT;

    return this.prisma.$transaction(async (tx) => {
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
        if (dto.quantity > availableFix) {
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
          quantity: new Prisma.Decimal(dto.quantity),
          processName: dto.processName.trim(),
          note: dto.note?.trim() || null,
          createdById: userId,
        },
      });
    });
  }

  async createAccessoryPrepBatch(
    orderId: string,
    dto: CreateAccessoryPrepBatchDto,
    userId: string,
  ) {
    const cleanAccColor = dto.accessoryColor.trim();
    const cleanClothColor = dto.clothColor?.trim() ?? '';
    const sourcePool = dto.sourcePool ?? AccessoryPrepSourcePool.NOT_SENT;

    return this.prisma.$transaction(async (tx) => {
      const [om, workshop] = await Promise.all([
        tx.orderMaterial.findFirst({
          where: { id: dto.orderMaterialId, orderId, deletedAt: null },
          select: { id: true },
        }),
        tx.workshop.findFirst({
          where: { id: dto.workshopId, deletedAt: null },
          select: { id: true },
        }),
      ]);

      if (!om) throw new NotFoundException('الإكسسوار غير موجود في هذا الطلب');
      if (!workshop) throw new NotFoundException('المشغل غير موجود');

      if (sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
        const availableFix = await this.getCurrentNeedsFixQty(
          tx,
          orderId,
          dto.orderMaterialId,
          cleanAccColor,
          cleanClothColor,
        );
        if (dto.sentQty > availableFix) {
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
          processName: dto.processName.trim(),
          sourcePool,
          sentQty: new Prisma.Decimal(dto.sentQty),
          ratePerPieceMinor: dto.ratePerPieceMinor ?? 0,
          note: dto.note?.trim() || null,
          createdById: userId,
        },
        include: {
          workshop: { select: { id: true, name: true } },
        },
      });
    });
  }

  async receiveAccessoryPrepBatch(
    batchId: string,
    dto: ReceiveAccessoryPrepBatchDto,
    userId: string,
  ) {
    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const readyQty = round3(Number(dto.readyQty ?? 0));
    const needsFixQty = round3(Number(dto.needsFixQty ?? 0));
    const totalIncoming = round3(readyQty + needsFixQty);

    if (totalIncoming <= 0) {
      throw new BadRequestException(
        'يرجى إدخال العدد الجاهز أو العدد الذي يحتاج تعديل',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.accessoryPrepBatch.findUnique({
        where: { id: batchId },
        include: {
          receipts: { select: { readyQty: true, needsFixQty: true } },
          orderMaterial: {
            select: { customName: true, material: { select: { name: true } } },
          },
        },
      });

      if (!batch) throw new NotFoundException('دفعة التجهيز غير موجودة');

      const alreadyReceived = round3(
        batch.receipts.reduce(
          (s, r) => s + Number(r.readyQty) + Number(r.needsFixQty),
          0,
        ),
      );
      const remaining = Math.max(
        0,
        round3(Number(batch.sentQty) - alreadyReceived),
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
        const accName =
          batch.orderMaterial.material?.name ??
          batch.orderMaterial.customName ??
          'إكسسوار';
        const colorLabel = batch.clothColor
          ? `${batch.accessoryColor} (قماش ${batch.clothColor})`
          : batch.accessoryColor;

        if (chargeMinor > 0) {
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
    });
  }

  async setAccessoryPrepStatus(
    orderId: string,
    dto: SetAccessoryPrepStatusDto,
    userId: string,
  ) {
    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const cleanAccColor = dto.accessoryColor.trim();
    const cleanClothColor = dto.clothColor?.trim() ?? '';
    const targetKey = this.prepKey(
      dto.orderMaterialId,
      cleanAccColor,
      cleanClothColor,
    );

    const targetNotSent = round3(Math.max(0, Number(dto.notSentQty || 0)));
    const targetInPrep = round3(Math.max(0, Number(dto.inPrepQty || 0)));
    const targetReady = round3(Math.max(0, Number(dto.readyQty || 0)));
    const targetNeedsFix = round3(
      Math.max(0, Number(dto.needsFixQty || 0)),
    );

    return this.prisma.$transaction(async (tx) => {
      const om = await tx.orderMaterial.findFirst({
        where: { id: dto.orderMaterialId, orderId, deletedAt: null },
        include: { breakdowns: true },
      });
      if (!om) {
        throw new NotFoundException('الإكسسوار غير موجود في هذا الطلب');
      }

      if (dto.note !== undefined) {
        await tx.orderMaterial.update({
          where: { id: om.id },
          data: {
            note: dto.note.trim() || null,
            version: { increment: 1 },
          },
        });
      }

      const fabrics = await tx.orderMaterial.findMany({
        where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
        include: { breakdowns: { select: { color: true, quantity: true } } },
      });
      const piecesByClothColor = new Map<string, number>();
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

      let neededQty = 0;
      if (om.breakdowns.length === 0) {
        neededQty = round3(Number(om.quantity || 0));
      } else {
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
                this.prepKey(om.id, accessoryColor, cleanCloth) !==
                  targetKey
              ) {
                continue;
              }
              const clothPieces =
                piecesByClothColor.get(cleanCloth.toLowerCase()) ?? 0;
              neededQty = round3(
                neededQty +
                  (perPiece != null
                    ? clothPieces * perPiece
                    : Number(breakdown.quantity || 0) /
                      linkedClothColors.length),
              );
            }
          } else if (
            this.prepKey(om.id, accessoryColor, '') === targetKey
          ) {
            neededQty = round3(
              neededQty + Number(breakdown.quantity || 0),
            );
          }
        }
      }

      const sumTarget = round3(
        targetNotSent + targetInPrep + targetReady + targetNeedsFix,
      );
      if (Math.abs(sumTarget - neededQty) > 0.01) {
        throw new BadRequestException(
          `مجموع الكميات (${sumTarget}) يجب أن يساوي الكمية المطلوبة (${neededQty})`,
        );
      }

      await tx.accessoryPrepRecord.deleteMany({
        where: {
          orderId,
          orderMaterialId: om.id,
          accessoryColor: cleanAccColor,
          clothColor: cleanClothColor,
        },
      });

      const matchingBatches = await tx.accessoryPrepBatch.findMany({
        where: {
          orderId,
          orderMaterialId: om.id,
          accessoryColor: cleanAccColor,
          clothColor: cleanClothColor,
        },
        select: { id: true },
      });
      if (matchingBatches.length > 0) {
        await tx.accessoryPrepReceipt.deleteMany({
          where: {
            batchId: { in: matchingBatches.map((batch) => batch.id) },
          },
        });
        await tx.workshopLedgerEntry.updateMany({
          where: {
            accessoryPrepBatchId: {
              in: matchingBatches.map((batch) => batch.id),
            },
          },
          data: { accessoryPrepBatchId: null },
        });
        await tx.accessoryPrepBatch.deleteMany({
          where: { id: { in: matchingBatches.map((batch) => batch.id) } },
        });
      }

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
            note: dto.note?.trim() || null,
            createdById: userId,
          },
        });
      }

      const ensureDefaultWorkshop = async () => {
        const existing = await tx.workshop.findFirst({
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        });
        if (existing) return existing.id;
        const created = await tx.workshop.create({
          data: {
            name: 'تجهيز داخلي',
            createdById: userId,
          },
          select: { id: true },
        });
        return created.id;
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
            note: dto.note?.trim() || null,
            createdById: userId,
          },
        });
      }

      if (targetNeedsFix > 0) {
        const workshopId = await ensureDefaultWorkshop();
        const batch = await tx.accessoryPrepBatch.create({
          data: {
            orderId,
            orderMaterialId: om.id,
            accessoryColor: cleanAccColor,
            clothColor: cleanClothColor,
            workshopId,
            processName: 'تعديل حالة',
            sourcePool: AccessoryPrepSourcePool.NEEDS_FIX,
            sentQty: new Prisma.Decimal(targetNeedsFix),
            ratePerPieceMinor: 0,
            note: dto.note?.trim() || null,
            createdById: userId,
          },
          select: { id: true },
        });
        await tx.accessoryPrepReceipt.create({
          data: {
            batchId: batch.id,
            readyQty: new Prisma.Decimal(0),
            needsFixQty: new Prisma.Decimal(targetNeedsFix),
            note: dto.note?.trim() || 'تعديل حالة',
            createdById: userId,
          },
        });
      }
    });

    return this.getOrderAccessoryPrep(orderId);
  }

  private async syncMaterialStepStatus(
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

    const count = await tx.orderMaterial.count({
      where: {
        orderId,
        deletedAt: null,
        kind:
          stepType === 'CLOTH'
            ? MaterialKind.FABRIC
            : { in: [MaterialKind.ACCESSORY, MaterialKind.ACCESSORY_ASSEMBLY] },
      },
    });

    if (count > 0 && step.status !== OrderStepStatus.DONE) {
      await tx.orderStep.update({
        where: { id: step.id },
        data: {
          status: OrderStepStatus.DONE,
          startedAt: step.startedAt ?? new Date(),
          doneAt: new Date(),
          version: { increment: 1 },
        },
      });
    } else if (count === 0 && step.status !== OrderStepStatus.NOT_STARTED) {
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

  private normalizeRolls(rolls?: number[] | null): number[] | null {
    if (!Array.isArray(rolls)) return null;
    const cleaned = rolls
      .map((r) => Math.round(Number(r) * 1000) / 1000)
      .filter((r) => !Number.isNaN(r) && r > 0);
    return cleaned.length > 0 ? cleaned : null;
  }

  private sumRolls(rolls?: number[] | null): number {
    if (!Array.isArray(rolls) || rolls.length === 0) return 0;
    return (
      Math.round(rolls.reduce((acc, r) => acc + Number(r || 0), 0) * 1000) /
      1000
    );
  }

  private isWeightUnit(unit: string) {
    const u = unit.trim().toLowerCase();
    return u === 'كغ' || u === 'كيلو' || u === 'kg';
  }

  private isMeterUnit(unit: string) {
    const u = unit.trim().toLowerCase();
    return u === 'متر' || u === 'م' || u === 'm';
  }

  private deriveVariantSnapshot(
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

  private buildDesiredVariantUsageMap(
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

  private async reconcileOrderMaterialStock(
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

  // ─────────────────────────────────────────────────────────────
  // Warehouse material CRUD
  // ─────────────────────────────────────────────────────────────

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

  private async findOneInTx(tx: Prisma.TransactionClient, id: string) {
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
      const adjs = await this.prisma.materialAdjustment.findMany({
        where: { variantId: { in: allVariantIds } },
        select: {
          variantId: true,
          rollsCountBefore: true,
          metersBefore: true,
          weightBefore: true,
        },
        orderBy: { createdAt: 'asc' },
      });

      for (const a of adjs) {
        if (!firstAdjByVariant.has(a.variantId)) {
          firstAdjByVariant.set(a.variantId, a);
        }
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

  // ─────────────────────────────────────────────────────────────
  // Order-material CRUD
  // ─────────────────────────────────────────────────────────────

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
    });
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
    const material = await this.prisma.material.findFirst({
      where: { id: materialId, deletedAt: null },
      select: { id: true, name: true, unit: true, kind: true },
    });
    if (!material) throw new NotFoundException('Material not found');

    const targetVariant = variantId
      ? await this.prisma.materialVariant.findFirst({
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
      : null;

    const [breakdowns, movements] = await Promise.all([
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
        include: {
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
        include: {
          variant: { select: { id: true, color: true } },
          order: { select: { id: true, orderNumber: true, title: true } },
          createdBy: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
    ]);

    const [adjustments, variantStockAgg] = await Promise.all([
      this.prisma.materialAdjustment.findMany({
        where: {
          materialId,
          ...(targetVariant ? { variantId: targetVariant.id } : {}),
        },
        include: {
          variant: { select: { id: true, color: true } },
          createdBy: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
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
      const currentStock =
        Math.round(Number(variantStockAgg._sum.quantity ?? 0) * 1000) / 1000;
      const current = this.deriveVariantSnapshot(
        targetVariant,
        material.unit,
        currentStock,
      );
      // Earliest adjustment's "before" snapshot is the original value
      const firstAdj =
        adjustments.length > 0 ? adjustments[adjustments.length - 1] : null;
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

    const orderIds = [
      ...new Set(breakdowns.map((b) => b.orderMaterial.orderId)),
    ];

    const cutByOrderColorSize = new Map<string, number>();
    const cutByOrderColor = new Map<string, number>();

    if (orderIds.length > 0) {
      const lines = await this.prisma.orderLine.findMany({
        where: { orderId: { in: orderIds } },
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

    const round3 = (n: number) => Math.round(n * 1000) / 1000;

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
          reservedQty: round3(r.reservedQty),
          cutConsumedQty: round3(r.cutConsumedQty),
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

      await tx.orderMaterial.update({
        where: { id },
        data: {
          ...(effectiveMaterialId !== existing.materialId
            ? { materialId: effectiveMaterialId }
            : {}),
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

      if (
        effectiveMaterialId &&
        (dto.variantUsages !== undefined || hasBreakdowns)
      ) {
        const material = await tx.material.findFirst({
          where: { id: effectiveMaterialId, deletedAt: null },
          select: { name: true, unit: true, kind: true },
        });

        if (material) {
          const skipMeterToKgDeduct =
            material.kind === MaterialKind.FABRIC &&
            !this.isMeterUnit(material.unit);

          const desiredByVariant = skipMeterToKgDeduct
            ? new Map<string | null, number>()
            : this.buildDesiredVariantUsageMap(
                breakdowns ?? [],
                dto.variantUsages,
              );

          await this.reconcileOrderMaterialStock(tx, {
            orderId,
            orderMaterialId: id,
            materialId: effectiveMaterialId,
            unit: material.unit,
            materialName: material.name,
            desiredByVariant,
            userId,
            note: dto.note ?? null,
          });
        }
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
    });
  }

  async deleteOrderMaterial(orderId: string, id: string, userId: string) {
    const existing = await this.prisma.orderMaterial.findFirst({
      where: { id, orderId, deletedAt: null },
      select: { id: true, kind: true, materialId: true },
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
        await this.syncOrderLinesFromFabrics(tx, orderId, userId);
      }

      await this.syncMaterialStepStatus(
        tx,
        orderId,
        existing.kind === MaterialKind.FABRIC ? 'CLOTH' : 'ACCESSORIES',
      );

      if (existing.materialId) {
        const material = await tx.material.findFirst({
          where: { id: existing.materialId, deletedAt: null },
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

      await this.syncMaterialStepStatus(tx, orderId, 'ACCESSORIES');
      await this.recalculateOrderAccessories(tx, orderId);

      return tx.orderMaterialBreakdown.findUniqueOrThrow({
        where: { id: breakdownId },
        include: { attachment: true },
      });
    });
  }

  async createAccessoryPrep(dto: CreateAccessoryPrepDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const cleanName = dto.name.trim();
      const cleanUnit = dto.unit.trim();
      const processLabel = dto.processName?.trim() || 'تجهيز إكسسوار';

      let material = await tx.material.findFirst({
        where: {
          kind: MaterialKind.ACCESSORY,
          name: { equals: cleanName, mode: 'insensitive' },
          deletedAt: null,
        },
        include: { variants: { where: { deletedAt: null } } },
      });

      if (!material) {
        material = await tx.material.create({
          data: {
            kind: MaterialKind.ACCESSORY,
            name: cleanName,
            unit: cleanUnit,
            supplier: dto.supplier?.trim() || null,
            note: dto.note?.trim() || null,
            createdById: userId,
          },
          include: { variants: { where: { deletedAt: null } } },
        });
      }

      let movedToWarehouseCount = 0;

      for (const v of dto.variants) {
        const cleanColor = v.color.trim();
        let variant = material.variants.find(
          (ev) => ev.color.trim().toLowerCase() === cleanColor.toLowerCase(),
        );

        if (!variant) {
          variant = await tx.materialVariant.create({
            data: {
              materialId: material.id,
              color: cleanColor,
              unitCostMinor: v.unitCostMinor ?? null,
              attachmentId: v.attachmentId ?? null,
            },
          });
          material.variants.push(variant);
        } else if (v.attachmentId && !variant.attachmentId) {
          variant = await tx.materialVariant.update({
            where: { id: variant.id },
            data: { attachmentId: v.attachmentId },
          });
        }

        // Only COMPLETED variants move into warehouse stock
        if (v.status === AccessoryPrepStatus.COMPLETED && v.quantity > 0) {
          movedToWarehouseCount += 1;
          await tx.stockMovement.create({
            data: {
              materialId: material.id,
              variantId: variant.id,
              type: StockMovementType.IN,
              quantity: new Prisma.Decimal(v.quantity),
              note: `مكتمل من عملية (${processLabel})${dto.note?.trim() ? ` — ${dto.note.trim()}` : ''}`,
              createdById: userId,
            },
          });
        }
      }

      const updated = await this.findOneInTx(tx, material.id);
      return {
        material: updated,
        movedToWarehouseCount,
      };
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
