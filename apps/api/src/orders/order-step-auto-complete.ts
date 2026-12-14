import {
  OrderStepStatus,
  OrderStepType,
  Prisma,
  ReturnDisposition,
  WorkshopSection,
  WorkshopTransferPool,
  WorkshopTransferTarget,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type AutoCompletableStep =
  | 'CUTTING'
  | 'WORKSHOP'
  | 'IRONING'
  | 'ACCESSORY_FITTING'
  | 'FINAL_CHECK'
  | 'DELIVERY';
export type BackfillTargetStep =
  'WORKSHOP' | 'IRONING' | 'ACCESSORY_FITTING' | 'FINAL_CHECK' | 'DELIVERY';
/**
 * Checks whether every OrderLine on the order has reached orderedQty for the
 * given step. Marks the step DONE when complete, or reverts DONE -> IN_PROGRESS
 * if counts fall short. Leaves SKIPPED steps untouched.
 */
export async function syncStepCompletion(
  tx: Prisma.TransactionClient | PrismaService,
  orderId: string,
  stepType: AutoCompletableStep,
) {
  const [step, lines] = await Promise.all([
    tx.orderStep.findUnique({
      where: {
        orderId_type: { orderId, type: stepType as OrderStepType },
      },
      select: { id: true, status: true, startedAt: true, doneAt: true },
    }),
    tx.orderLine.findMany({
      where: { orderId },
      select: { id: true, orderedQty: true },
    }),
  ]);

  if (!step || step.status === OrderStepStatus.SKIPPED) return;
  if (lines.length === 0) return;

  const lineIds = lines.map((l) => l.id);
  const doneByLine = new Map<string, number>();

  if (stepType === 'CUTTING') {
    const sums = await tx.cuttingRecord.groupBy({
      by: ['orderLineId'],
      where: { orderLineId: { in: lineIds } },
      _sum: { quantity: true },
    });
    for (const s of sums) {
      doneByLine.set(s.orderLineId, s._sum.quantity ?? 0);
    }
  } else if (stepType === 'WORKSHOP') {
    const sums = await tx.workshopTransfer.groupBy({
      by: ['orderLineId'],
      where: {
        orderLineId: { in: lineIds },
        toTarget: WorkshopTransferTarget.NEXT_STEP,
      },
      _sum: { quantity: true },
    });
    for (const s of sums) {
      doneByLine.set(s.orderLineId, s._sum.quantity ?? 0);
    }
  } else if (stepType === 'IRONING') {
    const [ironSums, packSums] = await Promise.all([
      tx.ironingRecord.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { quantity: true },
      }),
      tx.packagingRecord.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { quantity: true },
      }),
    ]);
    const ironMap = new Map(
      ironSums.map((s) => [s.orderLineId, s._sum.quantity ?? 0]),
    );
    const packMap = new Map(
      packSums.map((s) => [s.orderLineId, s._sum.quantity ?? 0]),
    );
    for (const id of lineIds) {
      doneByLine.set(id, Math.max(ironMap.get(id) ?? 0, packMap.get(id) ?? 0));
    }
  } else if (stepType === 'ACCESSORY_FITTING') {
    const sums = await tx.accessoryFittingRecord.groupBy({
      by: ['orderLineId'],
      where: { orderLineId: { in: lineIds } },
      _sum: { quantity: true },
    });
    for (const s of sums) {
      doneByLine.set(s.orderLineId, s._sum.quantity ?? 0);
    }
  } else if (stepType === 'FINAL_CHECK') {
    const sums = await tx.qualityCheck.groupBy({
      by: ['orderLineId'],
      where: { orderLineId: { in: lineIds } },
      _sum: { passedQty: true, rejectedQty: true },
    });
    for (const s of sums) {
      doneByLine.set(
        s.orderLineId,
        (s._sum.passedQty ?? 0) + (s._sum.rejectedQty ?? 0),
      );
    }
  } else if (stepType === 'DELIVERY') {
    const sums = await tx.deliveryItem.groupBy({
      by: ['orderLineId'],
      where: { orderLineId: { in: lineIds } },
      _sum: { quantity: true },
    });
    for (const s of sums) {
      doneByLine.set(s.orderLineId, s._sum.quantity ?? 0);
    }
  }

  const allComplete = lines.every(
    (l) => l.orderedQty > 0 && (doneByLine.get(l.id) ?? 0) >= l.orderedQty,
  );
  const anyProgress = lines.some((l) => (doneByLine.get(l.id) ?? 0) > 0);

  if (allComplete && step.status !== OrderStepStatus.DONE) {
    await tx.orderStep.update({
      where: { id: step.id },
      data: {
        status: OrderStepStatus.DONE,
        startedAt: step.startedAt ?? new Date(),
        doneAt: new Date(),
        version: { increment: 1 },
      },
    });
  } else if (!allComplete && step.status === OrderStepStatus.DONE) {
    await tx.orderStep.update({
      where: { id: step.id },
      data: {
        status: anyProgress
          ? OrderStepStatus.IN_PROGRESS
          : OrderStepStatus.NOT_STARTED,
        doneAt: null,
        version: { increment: 1 },
      },
    });
  }
}

export async function ensurePreviousStepsFilled(
  tx: Prisma.TransactionClient | PrismaService,
  params: {
    orderId: string;
    orderLineId: string;
    targetStep: BackfillTargetStep;
    requiredTotal: number;
    userId: string;
    steps: Array<{ type: OrderStepType; status: OrderStepStatus }>;
  },
) {
  const { orderId, orderLineId, targetStep, requiredTotal, userId, steps } =
    params;
  if (requiredTotal <= 0) return;

  const autoNote = 'إكمال تلقائي من مرحلة لاحقة';
  const applies = (t: OrderStepType) =>
    steps.find((s) => s.type === t)?.status !== OrderStepStatus.SKIPPED;

  // 1. CUTTING (required before WORKSHOP and everything after)
  const cutAgg = await tx.cuttingRecord.aggregate({
    where: { orderLineId },
    _sum: { quantity: true },
  });
  const cutQty = cutAgg._sum.quantity ?? 0;
  if (cutQty < requiredTotal) {
    await tx.cuttingRecord.create({
      data: {
        orderLineId,
        quantity: requiredTotal - cutQty,
        note: autoNote,
        createdById: userId,
      },
    });
    await syncStepCompletion(tx, orderId, 'CUTTING');
  }

  if (targetStep === 'WORKSHOP') return;

  // 2. WORKSHOP output (required before IRONING, ACCESSORY_FITTING, FINAL_CHECK, DELIVERY)
  const [releasedAgg, repairAgg] = await Promise.all([
    tx.workshopTransfer.aggregate({
      where: { orderLineId, toTarget: WorkshopTransferTarget.NEXT_STEP },
      _sum: { quantity: true },
    }),
    tx.returnItem.aggregate({
      where: { orderLineId, disposition: ReturnDisposition.REPAIR },
      _sum: { quantity: true },
    }),
  ]);
  const workshopOut =
    (releasedAgg._sum.quantity ?? 0) + (repairAgg._sum.quantity ?? 0);
  if (workshopOut < requiredTotal) {
    await tx.workshopTransfer.create({
      data: {
        orderId,
        orderLineId,
        fromSection: WorkshopSection.SEWING,
        fromPool: WorkshopTransferPool.READY,
        toTarget: WorkshopTransferTarget.NEXT_STEP,
        quantity: requiredTotal - workshopOut,
        note: autoNote,
        createdById: userId,
      },
    });
    await syncStepCompletion(tx, orderId, 'WORKSHOP');
  }

  if (targetStep === 'IRONING' || targetStep === 'ACCESSORY_FITTING') return;

  // 3. IRONING & ACCESSORY_FITTING (required before FINAL_CHECK and DELIVERY)
  if (applies(OrderStepType.IRONING)) {
    const [ironAgg, packAgg] = await Promise.all([
      tx.ironingRecord.aggregate({
        where: { orderLineId },
        _sum: { quantity: true },
      }),
      tx.packagingRecord.aggregate({
        where: { orderLineId },
        _sum: { quantity: true },
      }),
    ]);
    const ironed = Math.max(
      ironAgg._sum.quantity ?? 0,
      packAgg._sum.quantity ?? 0,
    );
    if (ironed < requiredTotal) {
      await tx.ironingRecord.create({
        data: {
          orderLineId,
          quantity: requiredTotal - ironed,
          note: autoNote,
          createdById: userId,
        },
      });
      await syncStepCompletion(tx, orderId, 'IRONING');
    }
  }

  if (applies(OrderStepType.ACCESSORY_FITTING)) {
    const fitAgg = await tx.accessoryFittingRecord.aggregate({
      where: { orderLineId },
      _sum: { quantity: true },
    });
    const fitted = fitAgg._sum.quantity ?? 0;
    if (fitted < requiredTotal) {
      await tx.accessoryFittingRecord.create({
        data: {
          orderLineId,
          quantity: requiredTotal - fitted,
          note: autoNote,
          createdById: userId,
        },
      });
      await syncStepCompletion(tx, orderId, 'ACCESSORY_FITTING');
    }
  }

  if (targetStep === 'FINAL_CHECK') return;

  // 4. FINAL_CHECK (required before DELIVERY)
  const qcAgg = await tx.qualityCheck.aggregate({
    where: { orderLineId },
    _sum: { passedQty: true },
  });
  const qcPassed = qcAgg._sum.passedQty ?? 0;
  if (qcPassed < requiredTotal) {
    await tx.qualityCheck.create({
      data: {
        orderLineId,
        passedQty: requiredTotal - qcPassed,
        rejectedQty: 0,
        note: autoNote,
        createdById: userId,
      },
    });
    await syncStepCompletion(tx, orderId, 'FINAL_CHECK');
  }
}
