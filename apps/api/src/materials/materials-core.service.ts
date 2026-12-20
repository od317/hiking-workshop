import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { syncStepCompletion } from '../orders/order-step-auto-complete';
import {
  MaterialKind,
  OrderStepStatus,
  OrderStepType,
  Prisma,
  WorkshopLedgerEntryType,
} from '@prisma/client';

type WorkshopSectionKey = 'SEWING' | 'BUTTONHOLES';

type BatchState = {
  id: string;
  orderLineId: string;
  section: WorkshopSectionKey;
  workshopId: string;
  sentQty: number;
  originalSentQty: number;
  ratePerPieceMinor: number;
  trimmedPieces: number;
  receipts: Array<{
    id: string;
    quantity: number;
    originalQty: number;
  }>;
};

type TransferState = {
  id: string;
  orderLineId: string;
  fromSection: WorkshopSectionKey;
  fromPool: string;
  toTarget: string;
  quantity: number;
  originalQty: number;
};

type ShrunkLine = { id: string; newOrderedQty: number };

const DOWNSTREAM_STEPS: OrderStepType[] = [
  OrderStepType.CUTTING,
  OrderStepType.WORKSHOP,
  OrderStepType.IRONING,
  OrderStepType.ACCESSORY_FITTING,
  OrderStepType.FINAL_CHECK,
  OrderStepType.DELIVERY,
];

const SYNC_STEP_NAMES = [
  'CUTTING',
  'WORKSHOP',
  'IRONING',
  'ACCESSORY_FITTING',
  'FINAL_CHECK',
  'DELIVERY',
] as const;

const AUTO_ADJUST_NOTE = 'تعديل تلقائي بعد تخفيض كمية القماش';

export class MaterialsCoreService {
  constructor(protected readonly prisma: PrismaService) {}

  protected async lockOrder(tx: Prisma.TransactionClient, orderId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`order-sync:${orderId}`}, 0))`;
  }

  protected round3(value: number): number {
    return Math.round(value * 1000) / 1000;
  }

  private groupByOrderLine<T extends { orderLineId: string }>(
    rows: T[],
  ): Map<string, T[]> {
    const map = new Map<string, T[]>();
    for (const row of rows) {
      const bucket = map.get(row.orderLineId);
      if (bucket) {
        bucket.push(row);
      } else {
        map.set(row.orderLineId, [row]);
      }
    }
    return map;
  }

  protected withAttachmentUrl<T extends { key: string } | null | undefined>(
    att: T,
  ) {
    if (!att) return null;
    return { ...att, url: `/uploads/${att.key}` };
  }

  protected normalizeClothColors(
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

  protected validateUniqueColorNumbers(
    items: Array<{ color: string; colorNum?: number | null }>,
  ): Map<string, number | null> {
    const numByColor = new Map<string, number | null>();
    const colorByNum = new Map<number, string>();

    for (const item of items) {
      const cleanColor = item.color.trim();
      if (!cleanColor) continue;
      const cKey = cleanColor.toLowerCase();

      const parsed = item.colorNum != null ? Number(item.colorNum) : NaN;
      if (item.colorNum != null && !Number.isFinite(parsed)) {
        throw new BadRequestException('رقم اللون غير صالح');
      }
      const rawNum = parsed > 0 ? Math.round(parsed) : null;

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

  protected async syncOrderLinesFromFabrics(
    tx: Prisma.TransactionClient,
    orderId: string,
    userId: string,
  ) {
    const fabrics = await tx.orderMaterial.findMany({
      where: { orderId, kind: MaterialKind.FABRIC, deletedAt: null },
      select: {
        breakdowns: {
          select: { color: true, size: true, quantity: true },
        },
      },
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

    const existingLines = await tx.orderLine.findMany({
      where: { orderId },
      select: { id: true, color: true, size: true, orderedQty: true },
    });

    const existingByKey = new Map(
      existingLines.map((l) => [`${l.color.trim()}\0${l.size.trim()}`, l]),
    );

    const linesToCreate: Array<{
      orderId: string;
      color: string;
      size: string;
      orderedQty: number;
    }> = [];
    const linesToUpdate: Array<{ id: string; orderedQty: number }> = [];
    const shrunkLines: ShrunkLine[] = [];

    for (const line of desired.values()) {
      if (line.orderedQty <= 0) continue;
      const key = `${line.color}\0${line.size}`;
      const prev = existingByKey.get(key);

      if (!prev) {
        linesToCreate.push({ orderId, ...line });
        continue;
      }

      if (prev.orderedQty !== line.orderedQty) {
        linesToUpdate.push({ id: prev.id, orderedQty: line.orderedQty });
        if (line.orderedQty < prev.orderedQty) {
          shrunkLines.push({ id: prev.id, newOrderedQty: line.orderedQty });
        }
      }
    }

    if (linesToCreate.length > 0) {
      await tx.orderLine.createMany({
        data: linesToCreate,
        skipDuplicates: true,
      });
    }

    for (const line of linesToUpdate) {
      await tx.orderLine.update({
        where: { id: line.id },
        data: { orderedQty: line.orderedQty, version: { increment: 1 } },
      });
    }

    if (shrunkLines.length > 0) {
      await this.clampOrderLinesBatch(tx, orderId, shrunkLines, userId);
    }

    const staleIds = existingLines
      .filter((l) => !desired.has(`${l.color.trim()}\0${l.size.trim()}`))
      .map((l) => l.id);

    if (staleIds.length > 0) {
      await this.deleteStaleOrderLines(tx, staleIds);
    }

    if (desired.size === 0) {
      await tx.orderStep.updateMany({
        where: {
          orderId,
          type: { in: DOWNSTREAM_STEPS },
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
      for (const st of SYNC_STEP_NAMES) {
        await syncStepCompletion(tx, orderId, st);
      }
    }
  }

  private async deleteStaleOrderLines(
    tx: Prisma.TransactionClient,
    staleIds: string[],
  ) {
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

    await tx.workshopTransfer.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await tx.cuttingRecord.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await tx.hold.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await tx.ironingRecord.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await tx.packagingRecord.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await tx.accessoryFittingRecord.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await tx.qualityCheck.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });

    const staleReturns = await tx.returnItem.findMany({
      where: { orderLineId: { in: staleIds } },
      select: { returnId: true },
      distinct: ['returnId'],
    });
    const affectedReturnIds = staleReturns.map((r) => r.returnId);
    await tx.returnItem.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await this.deleteEmptyReturns(tx, affectedReturnIds);

    const staleDeliveries = await tx.deliveryItem.findMany({
      where: { orderLineId: { in: staleIds } },
      select: { deliveryId: true },
      distinct: ['deliveryId'],
    });
    const affectedDeliveryIds = staleDeliveries.map((d) => d.deliveryId);
    await tx.deliveryItem.deleteMany({
      where: { orderLineId: { in: staleIds } },
    });
    await this.deleteEmptyDeliveries(tx, affectedDeliveryIds);

    await tx.orderLine.deleteMany({
      where: { id: { in: staleIds } },
    });
  }

  private async deleteEmptyDeliveries(
    tx: Prisma.TransactionClient,
    deliveryIds: string[],
  ) {
    if (deliveryIds.length === 0) return;
    const stillUsed = await tx.deliveryItem.findMany({
      where: { deliveryId: { in: deliveryIds } },
      select: { deliveryId: true },
      distinct: ['deliveryId'],
    });
    const nonEmpty = new Set(stillUsed.map((r) => r.deliveryId));
    const emptyIds = deliveryIds.filter((id) => !nonEmpty.has(id));
    if (emptyIds.length > 0) {
      await tx.delivery.deleteMany({ where: { id: { in: emptyIds } } });
    }
  }

  private async deleteEmptyReturns(
    tx: Prisma.TransactionClient,
    returnIds: string[],
  ) {
    if (returnIds.length === 0) return;
    const stillUsed = await tx.returnItem.findMany({
      where: { returnId: { in: returnIds } },
      select: { returnId: true },
      distinct: ['returnId'],
    });
    const nonEmpty = new Set(stillUsed.map((r) => r.returnId));
    const emptyIds = returnIds.filter((id) => !nonEmpty.has(id));
    if (emptyIds.length > 0) {
      await tx.return.deleteMany({ where: { id: { in: emptyIds } } });
    }
  }

  private clampWorkshopSectionInMemory(
    batches: BatchState[],
    maxSentQty: number,
  ): { totalReceived: number; trimmedPieces: number } {
    let totalSent = 0;
    for (const b of batches) totalSent += b.sentQty;

    let excessSent = totalSent - maxSentQty;
    let totalTrimmed = 0;

    for (const batch of batches) {
      if (excessSent <= 0) break;

      const reduceSent = Math.min(batch.sentQty, excessSent);
      batch.sentQty -= reduceSent;
      excessSent -= reduceSent;

      let batchReceived = 0;
      for (const r of batch.receipts) batchReceived += r.quantity;
      let excessReceipts = Math.max(0, batchReceived - batch.sentQty);

      for (const receipt of batch.receipts) {
        if (excessReceipts <= 0) break;
        const reduceReceipt = Math.min(receipt.quantity, excessReceipts);
        receipt.quantity -= reduceReceipt;
        excessReceipts -= reduceReceipt;
        batch.trimmedPieces += reduceReceipt;
        totalTrimmed += reduceReceipt;
      }
    }

    let totalReceived = 0;
    for (const b of batches) {
      for (const r of b.receipts) totalReceived += r.quantity;
    }

    return { totalReceived, trimmedPieces: totalTrimmed };
  }

  private planTrimByQty<T extends { id: string; quantity: number }>(
    rows: T[],
    maxAllowed: number,
    updates: Array<{ id: string; quantity: number }>,
    deleteIds: string[],
    onDelete?: (row: T) => void,
  ): number {
    let total = 0;
    for (const row of rows) total += row.quantity;

    let excess = total - maxAllowed;
    for (const row of rows) {
      if (excess <= 0) break;
      const reduceBy = Math.min(row.quantity, excess);
      const nextQuantity = row.quantity - reduceBy;
      excess -= reduceBy;

      if (nextQuantity <= 0) {
        deleteIds.push(row.id);
        onDelete?.(row);
      } else {
        updates.push({ id: row.id, quantity: nextQuantity });
      }
    }

    return Math.min(total, maxAllowed);
  }

  // Backward-compatible single-line entry point if subclasses call it directly
  protected async clampOrderLineToOrderedQty(
    tx: Prisma.TransactionClient,
    orderId: string,
    orderLineId: string,
    newOrderedQty: number,
    userId: string,
  ) {
    await this.clampOrderLinesBatch(
      tx,
      orderId,
      [{ id: orderLineId, newOrderedQty }],
      userId,
    );
  }

  protected async clampOrderLinesBatch(
    tx: Prisma.TransactionClient,
    orderId: string,
    shrunkLines: ShrunkLine[],
    userId: string,
  ) {
    if (shrunkLines.length === 0) return;

    const shrunkIds = shrunkLines.map((l) => l.id);
    const orderedQtyByLine = new Map(
      shrunkLines.map((l) => [l.id, l.newOrderedQty]),
    );

    // 10 flat batch reads regardless of how many lines shrank
    const steps = await tx.orderStep.findMany({
      where: { orderId },
      select: { type: true, status: true },
    });
    const skippedSteps = new Set<OrderStepType>(
      steps
        .filter((s) => s.status === OrderStepStatus.SKIPPED)
        .map((s) => s.type),
    );

    const cutSums = await tx.cuttingRecord.groupBy({
      by: ['orderLineId'],
      where: { orderLineId: { in: shrunkIds } },
      _sum: { quantity: true },
    });
    const cutSumByLine = new Map(
      cutSums.map((row) => [row.orderLineId, row._sum.quantity ?? 0]),
    );

    const rawBatches = await tx.workshopBatch.findMany({
      where: { orderLineId: { in: shrunkIds } },
      select: {
        id: true,
        orderLineId: true,
        section: true,
        workshopId: true,
        sentQty: true,
        ratePerPieceMinor: true,
        receipts: {
          select: { id: true, quantity: true },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const batchStates: BatchState[] = rawBatches.map((b) => ({
      id: b.id,
      orderLineId: b.orderLineId,
      section: b.section as WorkshopSectionKey,
      workshopId: b.workshopId,
      sentQty: b.sentQty,
      originalSentQty: b.sentQty,
      ratePerPieceMinor: b.ratePerPieceMinor,
      trimmedPieces: 0,
      receipts: b.receipts.map((r) => ({
        id: r.id,
        quantity: r.quantity,
        originalQty: r.quantity,
      })),
    }));
    const batchesByLine = this.groupByOrderLine(batchStates);

    const rawTransfers = await tx.workshopTransfer.findMany({
      where: { orderLineId: { in: shrunkIds } },
      select: {
        id: true,
        orderLineId: true,
        fromSection: true,
        fromPool: true,
        toTarget: true,
        quantity: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    const transferStates: TransferState[] = rawTransfers.map((t) => ({
      id: t.id,
      orderLineId: t.orderLineId,
      fromSection: t.fromSection as WorkshopSectionKey,
      fromPool: t.fromPool,
      toTarget: t.toTarget,
      quantity: t.quantity,
      originalQty: t.quantity,
    }));
    const transfersByLine = this.groupByOrderLine(transferStates);

    const ironingByLine = this.groupByOrderLine(
      await tx.ironingRecord.findMany({
        where: { orderLineId: { in: shrunkIds } },
        select: { id: true, orderLineId: true, quantity: true },
        orderBy: { createdAt: 'desc' },
      }),
    );
    const packagingByLine = this.groupByOrderLine(
      await tx.packagingRecord.findMany({
        where: { orderLineId: { in: shrunkIds } },
        select: { id: true, orderLineId: true, quantity: true },
        orderBy: { createdAt: 'desc' },
      }),
    );
    const fittingByLine = this.groupByOrderLine(
      await tx.accessoryFittingRecord.findMany({
        where: { orderLineId: { in: shrunkIds } },
        select: { id: true, orderLineId: true, quantity: true },
        orderBy: { createdAt: 'desc' },
      }),
    );
    const qcByLine = this.groupByOrderLine(
      await tx.qualityCheck.findMany({
        where: { orderLineId: { in: shrunkIds } },
        select: {
          id: true,
          orderLineId: true,
          passedQty: true,
          rejectedQty: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
    const deliveryByLine = this.groupByOrderLine(
      await tx.deliveryItem.findMany({
        where: { orderLineId: { in: shrunkIds } },
        select: {
          id: true,
          orderLineId: true,
          deliveryId: true,
          quantity: true,
        },
        orderBy: { delivery: { createdAt: 'desc' } },
      }),
    );
    const returnByLine = this.groupByOrderLine(
      await tx.returnItem.findMany({
        where: { orderLineId: { in: shrunkIds } },
        select: { id: true, orderLineId: true, returnId: true, quantity: true },
        orderBy: { return: { createdAt: 'desc' } },
      }),
    );
    const openHolds = await tx.hold.findMany({
      where: { orderLineId: { in: shrunkIds }, status: 'OPEN' },
      select: { id: true, orderLineId: true, quantity: true },
    });

    // Queues for batched writes
    const cuttingAdjustments: Prisma.CuttingRecordCreateManyInput[] = [];
    const batchDeleteIds: string[] = [];
    const batchUpdates: Array<{ id: string; sentQty: number }> = [];
    const receiptDeleteIds: string[] = [];
    const receiptUpdates: Array<{ id: string; quantity: number }> = [];
    const ledgerCreates: Prisma.WorkshopLedgerEntryCreateManyInput[] = [];
    const transferDeleteIds: string[] = [];
    const transferUpdates: Array<{ id: string; quantity: number }> = [];

    const ironingDeleteIds: string[] = [];
    const ironingUpdates: Array<{ id: string; quantity: number }> = [];
    const packagingDeleteIds: string[] = [];
    const packagingUpdates: Array<{ id: string; quantity: number }> = [];
    const fittingDeleteIds: string[] = [];
    const fittingUpdates: Array<{ id: string; quantity: number }> = [];

    const qcDeleteIds: string[] = [];
    const qcUpdates: Array<{
      id: string;
      passedQty: number;
      rejectedQty: number;
    }> = [];

    const deliveryDeleteIds: string[] = [];
    const deliveryUpdates: Array<{ id: string; quantity: number }> = [];
    const affectedDeliveryIds = new Set<string>();

    const returnDeleteIds: string[] = [];
    const returnUpdates: Array<{ id: string; quantity: number }> = [];
    const affectedReturnIds = new Set<string>();

    // Compute all line reductions purely in memory
    for (const { id: orderLineId, newOrderedQty } of shrunkLines) {
      const currentCutQty = cutSumByLine.get(orderLineId) ?? 0;
      if (currentCutQty > newOrderedQty) {
        cuttingAdjustments.push({
          orderLineId,
          quantity: newOrderedQty - currentCutQty,
          note: AUTO_ADJUST_NOTE,
          createdById: userId,
        });
      }

      const lineBatches = batchesByLine.get(orderLineId) ?? [];
      const sewingBatches = lineBatches.filter((b) => b.section === 'SEWING');
      const bhBatches = lineBatches.filter((b) => b.section === 'BUTTONHOLES');

      const sewingReceived = this.clampWorkshopSectionInMemory(
        sewingBatches,
        newOrderedQty,
      ).totalReceived;
      let buttonholesReceived = this.clampWorkshopSectionInMemory(
        bhBatches,
        newOrderedQty,
      ).totalReceived;

      const lineTransfers = transfersByLine.get(orderLineId) ?? [];
      const nextStepTransfers = lineTransfers.filter(
        (t) => t.toTarget === 'NEXT_STEP',
      );

      let totalNextStep = 0;
      let sewingNextStep = 0;
      let bhNextStep = 0;
      for (const t of nextStepTransfers) {
        totalNextStep += t.quantity;
        if (t.fromSection === 'SEWING') sewingNextStep += t.quantity;
        else bhNextStep += t.quantity;
      }

      let excessTotalNext = Math.max(0, totalNextStep - newOrderedQty);
      let excessSewingNext = Math.max(0, sewingNextStep - sewingReceived);
      let excessBhNext = Math.max(0, bhNextStep - buttonholesReceived);

      for (const t of nextStepTransfers) {
        const sectionExcess =
          t.fromSection === 'SEWING' ? excessSewingNext : excessBhNext;
        const neededReduction = Math.max(excessTotalNext, sectionExcess);
        if (neededReduction <= 0 || t.quantity <= 0) continue;

        const reduceBy = Math.min(t.quantity, neededReduction);
        t.quantity -= reduceBy;
        excessTotalNext = Math.max(0, excessTotalNext - reduceBy);
        if (t.fromSection === 'SEWING') {
          excessSewingNext = Math.max(0, excessSewingNext - reduceBy);
        } else {
          excessBhNext = Math.max(0, excessBhNext - reduceBy);
        }
      }

      let finalSewingNext = 0;
      let finalBhNext = 0;
      for (const t of nextStepTransfers) {
        if (t.fromSection === 'SEWING') finalSewingNext += t.quantity;
        else finalBhNext += t.quantity;
      }

      const clampReadyOut = (
        section: WorkshopSectionKey,
        maxReadyOut: number,
      ) => {
        const readyOut = lineTransfers.filter(
          (t) =>
            t.fromSection === section &&
            t.fromPool === 'READY' &&
            t.toTarget !== 'NEXT_STEP',
        );
        let total = 0;
        for (const t of readyOut) total += t.quantity;
        let excess = Math.max(0, total - maxReadyOut);
        for (const t of readyOut) {
          if (excess <= 0) break;
          const reduceBy = Math.min(t.quantity, excess);
          t.quantity -= reduceBy;
          excess -= reduceBy;
        }
      };

      clampReadyOut('SEWING', Math.max(0, sewingReceived - finalSewingNext));
      clampReadyOut(
        'BUTTONHOLES',
        Math.max(0, buttonholesReceived - finalBhNext),
      );

      for (const section of ['SEWING', 'BUTTONHOLES'] as const) {
        const availableTransfers = lineTransfers.filter(
          (t) => t.fromSection === section && t.fromPool === 'AVAILABLE',
        );
        let total = 0;
        for (const t of availableTransfers) total += t.quantity;
        let excess = Math.max(0, total - newOrderedQty);
        for (const t of availableTransfers) {
          if (excess <= 0) break;
          const reduceBy = Math.min(t.quantity, excess);
          t.quantity -= reduceBy;
          excess -= reduceBy;
        }
      }

      // Pass 2: cap BUTTONHOLES batches by actual transferred-in qty
      let bhTransferredIn = 0;
      for (const t of lineTransfers) {
        if (t.toTarget === 'BUTTONHOLES') bhTransferredIn += t.quantity;
      }
      const pass2 = this.clampWorkshopSectionInMemory(
        bhBatches,
        Math.min(newOrderedQty, bhTransferredIn),
      );
      buttonholesReceived = pass2.totalReceived;

      // Re-clamp BUTTONHOLES outbound transfers if pass 2 trimmed any receipts
      if (pass2.trimmedPieces > 0) {
        let updatedBhNext = 0;
        for (const t of nextStepTransfers) {
          if (t.fromSection !== 'SEWING') updatedBhNext += t.quantity;
        }
        let extraBhNext = Math.max(0, updatedBhNext - buttonholesReceived);
        for (const t of nextStepTransfers) {
          if (extraBhNext <= 0) break;
          if (t.fromSection === 'SEWING' || t.quantity <= 0) continue;
          const reduceBy = Math.min(t.quantity, extraBhNext);
          t.quantity -= reduceBy;
          extraBhNext -= reduceBy;
        }
        let recomputedFinalBhNext = 0;
        for (const t of nextStepTransfers) {
          if (t.fromSection !== 'SEWING') recomputedFinalBhNext += t.quantity;
        }
        clampReadyOut(
          'BUTTONHOLES',
          Math.max(0, buttonholesReceived - recomputedFinalBhNext),
        );
      }

      for (const b of lineBatches) {
        if (b.sentQty <= 0) {
          batchDeleteIds.push(b.id);
          for (const r of b.receipts) receiptDeleteIds.push(r.id);
          continue;
        }
        if (b.sentQty !== b.originalSentQty) {
          batchUpdates.push({ id: b.id, sentQty: b.sentQty });
        }
        if (b.trimmedPieces > 0 && b.ratePerPieceMinor > 0) {
          ledgerCreates.push({
            workshopId: b.workshopId,
            type: WorkshopLedgerEntryType.ADJUST,
            amountMinor: -(b.trimmedPieces * b.ratePerPieceMinor),
            batchId: b.id,
            note: AUTO_ADJUST_NOTE,
            createdById: userId,
          });
        }
        for (const r of b.receipts) {
          if (r.quantity <= 0) {
            receiptDeleteIds.push(r.id);
          } else if (r.quantity !== r.originalQty) {
            receiptUpdates.push({ id: r.id, quantity: r.quantity });
          }
        }
      }

      for (const t of lineTransfers) {
        if (t.quantity === t.originalQty) continue;
        if (t.quantity <= 0) {
          transferDeleteIds.push(t.id);
        } else {
          transferUpdates.push({ id: t.id, quantity: t.quantity });
        }
      }

      let finalWorkshopOutput = 0;
      for (const t of nextStepTransfers) finalWorkshopOutput += t.quantity;

      const maxStageOutput = skippedSteps.has(OrderStepType.WORKSHOP)
        ? newOrderedQty
        : Math.min(newOrderedQty, finalWorkshopOutput);

      const finalIroned = this.planTrimByQty(
        ironingByLine.get(orderLineId) ?? [],
        maxStageOutput,
        ironingUpdates,
        ironingDeleteIds,
      );
      const finalPackaged = this.planTrimByQty(
        packagingByLine.get(orderLineId) ?? [],
        maxStageOutput,
        packagingUpdates,
        packagingDeleteIds,
      );
      const finalFitted = this.planTrimByQty(
        fittingByLine.get(orderLineId) ?? [],
        maxStageOutput,
        fittingUpdates,
        fittingDeleteIds,
      );

      const qcGates: number[] = [];
      if (!skippedSteps.has(OrderStepType.IRONING)) {
        qcGates.push(Math.max(finalIroned, finalPackaged));
      }
      if (!skippedSteps.has(OrderStepType.ACCESSORY_FITTING)) {
        qcGates.push(finalFitted);
      }
      const maxReadyForQc =
        qcGates.length > 0 ? Math.min(...qcGates) : maxStageOutput;

      const qcRows = qcByLine.get(orderLineId) ?? [];
      let totalQc = 0;
      let finalQcPassed = 0;
      for (const qc of qcRows) {
        totalQc += qc.passedQty + qc.rejectedQty;
        finalQcPassed += qc.passedQty;
      }
      let excessQc = totalQc - maxReadyForQc;
      for (const qc of qcRows) {
        if (excessQc <= 0) break;
        const rowTotal = qc.passedQty + qc.rejectedQty;
        const reduceBy = Math.min(rowTotal, excessQc);
        excessQc -= reduceBy;

        const reduceRejected = Math.min(qc.rejectedQty, reduceBy);
        const reducePassed = reduceBy - reduceRejected;
        const nextRejected = qc.rejectedQty - reduceRejected;
        const nextPassed = qc.passedQty - reducePassed;
        finalQcPassed -= reducePassed;

        if (nextPassed + nextRejected <= 0) {
          qcDeleteIds.push(qc.id);
        } else {
          qcUpdates.push({
            id: qc.id,
            passedQty: nextPassed,
            rejectedQty: nextRejected,
          });
        }
      }

      const finalDelivered = this.planTrimByQty(
        deliveryByLine.get(orderLineId) ?? [],
        Math.max(0, finalQcPassed),
        deliveryUpdates,
        deliveryDeleteIds,
        (item) => affectedDeliveryIds.add(item.deliveryId),
      );

      this.planTrimByQty(
        returnByLine.get(orderLineId) ?? [],
        Math.max(0, finalDelivered),
        returnUpdates,
        returnDeleteIds,
        (item) => affectedReturnIds.add(item.returnId),
      );
    }

    // Flush all mutations in FK-safe order
    if (cuttingAdjustments.length > 0) {
      await tx.cuttingRecord.createMany({ data: cuttingAdjustments });
    }

    if (batchDeleteIds.length > 0) {
      await tx.workshopLedgerEntry.deleteMany({
        where: { batchId: { in: batchDeleteIds } },
      });
    }
    if (receiptDeleteIds.length > 0) {
      await tx.workshopBatchReceipt.deleteMany({
        where: { id: { in: receiptDeleteIds } },
      });
    }
    if (batchDeleteIds.length > 0) {
      await tx.workshopBatch.deleteMany({
        where: { id: { in: batchDeleteIds } },
      });
    }
    for (const b of batchUpdates) {
      await tx.workshopBatch.update({
        where: { id: b.id },
        data: { sentQty: b.sentQty, version: { increment: 1 } },
      });
    }
    for (const r of receiptUpdates) {
      await tx.workshopBatchReceipt.update({
        where: { id: r.id },
        data: { quantity: r.quantity },
      });
    }
    if (ledgerCreates.length > 0) {
      await tx.workshopLedgerEntry.createMany({ data: ledgerCreates });
    }

    if (transferDeleteIds.length > 0) {
      await tx.workshopTransfer.deleteMany({
        where: { id: { in: transferDeleteIds } },
      });
    }
    for (const t of transferUpdates) {
      await tx.workshopTransfer.update({
        where: { id: t.id },
        data: { quantity: t.quantity },
      });
    }

    if (ironingDeleteIds.length > 0) {
      await tx.ironingRecord.deleteMany({
        where: { id: { in: ironingDeleteIds } },
      });
    }
    for (const r of ironingUpdates) {
      await tx.ironingRecord.update({
        where: { id: r.id },
        data: { quantity: r.quantity },
      });
    }

    if (packagingDeleteIds.length > 0) {
      await tx.packagingRecord.deleteMany({
        where: { id: { in: packagingDeleteIds } },
      });
    }
    for (const r of packagingUpdates) {
      await tx.packagingRecord.update({
        where: { id: r.id },
        data: { quantity: r.quantity },
      });
    }

    if (fittingDeleteIds.length > 0) {
      await tx.accessoryFittingRecord.deleteMany({
        where: { id: { in: fittingDeleteIds } },
      });
    }
    for (const r of fittingUpdates) {
      await tx.accessoryFittingRecord.update({
        where: { id: r.id },
        data: { quantity: r.quantity },
      });
    }

    if (qcDeleteIds.length > 0) {
      await tx.qualityCheck.deleteMany({
        where: { id: { in: qcDeleteIds } },
      });
    }
    for (const qc of qcUpdates) {
      await tx.qualityCheck.update({
        where: { id: qc.id },
        data: { passedQty: qc.passedQty, rejectedQty: qc.rejectedQty },
      });
    }

    if (returnDeleteIds.length > 0) {
      await tx.returnItem.deleteMany({
        where: { id: { in: returnDeleteIds } },
      });
    }
    for (const r of returnUpdates) {
      await tx.returnItem.update({
        where: { id: r.id },
        data: { quantity: r.quantity },
      });
    }
    await this.deleteEmptyReturns(tx, [...affectedReturnIds]);

    if (deliveryDeleteIds.length > 0) {
      await tx.deliveryItem.deleteMany({
        where: { id: { in: deliveryDeleteIds } },
      });
    }
    for (const d of deliveryUpdates) {
      await tx.deliveryItem.update({
        where: { id: d.id },
        data: { quantity: d.quantity },
      });
    }
    await this.deleteEmptyDeliveries(tx, [...affectedDeliveryIds]);

    const holdIdsByTargetQty = new Map<number, string[]>();
    for (const hold of openHolds) {
      const targetQty = orderedQtyByLine.get(hold.orderLineId)!;
      if (hold.quantity > targetQty) {
        const ids = holdIdsByTargetQty.get(targetQty);
        if (ids) ids.push(hold.id);
        else holdIdsByTargetQty.set(targetQty, [hold.id]);
      }
    }
    for (const [targetQty, ids] of holdIdsByTargetQty) {
      await tx.hold.updateMany({
        where: { id: { in: ids } },
        data: { quantity: targetQty, version: { increment: 1 } },
      });
    }
  }

  protected normalizeBreakdowns(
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

    const numByColor =
      kind === MaterialKind.FABRIC
        ? this.validateUniqueColorNumbers(breakdowns)
        : null;

    return breakdowns.map((b) => {
      const color = b.color.trim();
      if (!color) {
        throw new BadRequestException('Color is required in breakdown');
      }

      if (kind === MaterialKind.FABRIC) {
        const size = b.size?.trim() || null;
        if (!size) {
          throw new BadRequestException(
            'Size is required for fabric breakdown',
          );
        }

        const qty = Number(b.quantity ?? 0);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new BadRequestException('Quantity must be greater than zero');
        }

        const rawPerPiece =
          b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null;
        const perPiece =
          rawPerPiece != null && Number.isFinite(rawPerPiece) && rawPerPiece > 0
            ? this.round3(rawPerPiece)
            : null;

        let computedStockUsed: number | null;
        if (b.stockUsedQty != null) {
          const rawStockUsed = Number(b.stockUsedQty);
          if (!Number.isFinite(rawStockUsed) || rawStockUsed < 0) {
            throw new BadRequestException(
              'Stock used quantity must be a non-negative number',
            );
          }
          computedStockUsed = this.round3(rawStockUsed);
        } else {
          computedStockUsed =
            perPiece != null ? this.round3(qty * perPiece) : null;
        }

        const width = b.width != null ? Number(b.width) : NaN;
        const height = b.height != null ? Number(b.height) : NaN;
        const edgeSpace = b.edgeSpace != null ? Number(b.edgeSpace) : NaN;
        const pieceCount = b.pieceCount != null ? Number(b.pieceCount) : NaN;

        return {
          color,
          colorNum: numByColor?.get(color.toLowerCase()) ?? null,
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
            Number.isFinite(width) && width > 0
              ? new Prisma.Decimal(width)
              : null,
          height:
            Number.isFinite(height) && height > 0
              ? new Prisma.Decimal(height)
              : null,
          edgeSpace:
            Number.isFinite(edgeSpace) && edgeSpace >= 0
              ? new Prisma.Decimal(edgeSpace)
              : null,
          pieceCount:
            Number.isFinite(pieceCount) && pieceCount >= 0
              ? Math.round(pieceCount)
              : null,
        };
      }

      const perPiece = Number(b.qtyPerPiece ?? b.quantity ?? 0);
      if (!Number.isFinite(perPiece) || perPiece <= 0) {
        throw new BadRequestException(
          'Quantity per piece must be greater than zero',
        );
      }

      const normalizedCloth = this.normalizeClothColors(
        b.clothColors,
        b.clothColor,
      );

      const rawUsed = b.stockUsedQty != null ? Number(b.stockUsedQty) : NaN;
      const explicitUsed =
        Number.isFinite(rawUsed) && rawUsed >= 0 ? this.round3(rawUsed) : null;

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
}
