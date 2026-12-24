import { OrderStepStatus, OrderStepType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { syncStepCompletion } from './order-step-auto-complete';

const DOWNSTREAM_PIECE_STEPS: OrderStepType[] = [
  OrderStepType.WORKSHOP,
  OrderStepType.IRONING,
  OrderStepType.ACCESSORY_FITTING,
  OrderStepType.FINAL_CHECK,
  OrderStepType.DELIVERY,
];

type AutoCompletableStep = Parameters<typeof syncStepCompletion>[2];

/**
 * Keeps `OrderLine.orderedQty` (مطلوب) aligned with Cutting as the source of truth:
 * - If total cut pieces exceed `orderedQty` (e.g., 40/40 + 10 = 50), bumps `orderedQty` to `totalCut` (50/50).
 * - When `orderedQty` increases, re-opens any downstream piece step that was marked DONE at the old count
 *   and re-syncs completion status across all piece steps.
 * - Optional `shrinkBy` is used when undoing a backfill so `orderedQty` rolls back cleanly.
 */
export async function syncOrderLineTargetFromCutting(
  tx: Prisma.TransactionClient | PrismaService,
  orderId: string,
  orderLineId: string,
  options?: { shrinkBy?: number },
) {
  const [line, cutAgg] = await Promise.all([
    tx.orderLine.findUnique({
      where: { id: orderLineId },
      select: { id: true, orderedQty: true },
    }),
    tx.cuttingRecord.aggregate({
      where: { orderLineId },
      _sum: { quantity: true },
    }),
  ]);

  if (!line) return { orderedQty: 0, totalCut: 0, changed: false };

  const totalCut = Math.max(0, cutAgg._sum.quantity ?? 0);
  let nextOrderedQty = line.orderedQty;

  if (options?.shrinkBy && options.shrinkBy > 0) {
    nextOrderedQty = Math.max(totalCut, line.orderedQty - options.shrinkBy);
  } else if (totalCut > line.orderedQty) {
    nextOrderedQty = totalCut;
  }

  const increased = nextOrderedQty > line.orderedQty;
  const changed = nextOrderedQty !== line.orderedQty;

  if (changed) {
    await tx.orderLine.update({
      where: { id: orderLineId },
      data: {
        orderedQty: nextOrderedQty,
        version: { increment: 1 },
      },
    });
  }

  // If مطلوب grew (e.g. 40 -> 50), any downstream step already marked DONE at 40/40 must re-evaluate
  if (increased) {
    await tx.orderStep.updateMany({
      where: {
        orderId,
        type: { in: DOWNSTREAM_PIECE_STEPS },
        status: OrderStepStatus.DONE,
      },
      data: {
        status: OrderStepStatus.IN_PROGRESS,
        doneAt: null,
        version: { increment: 1 },
      },
    });
  }

  // Re-sync CUTTING and every non-skipped downstream piece step
  const stepsToSync: OrderStepType[] = [
    OrderStepType.CUTTING,
    ...DOWNSTREAM_PIECE_STEPS,
  ];
  for (const stepType of stepsToSync) {
    await syncStepCompletion(tx, orderId, stepType as AutoCompletableStep);
  }

  return { orderedQty: nextOrderedQty, totalCut, changed };
}
