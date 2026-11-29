import { HoldStatus, OrderStepStatus, OrderStepType } from '@prisma/client';

export interface TrackingPendingItem {
  step: OrderStepType;
  type: 'STEP_INCOMPLETE' | 'HOLD' | 'UNCUT' | 'AT_WORKSHOP' | 'UNINSPECTED';
  qty?: number;
  message: string;
}

export interface OrderTracking {
  currentStep: OrderStepType | null;
  currentStatus: 'IN_PROGRESS' | 'BLOCKED' | 'NOT_STARTED' | 'COMPLETED';
  hasPendingFromPrevious: boolean;
  pendingCount: number;
  pendingItems: TrackingPendingItem[];
}

const STEP_LABELS_AR: Record<OrderStepType, string> = {
  PATTERN: 'الباترون',
  SAMPLE: 'العينة',
  ACCESSORIES: 'الإكسسوارات',
  CLOTH: 'القماش',
  CUTTING: 'القص',
  WORKSHOP: 'المشغل',
  IRONING: 'الكوي',
  ACCESSORY_FITTING: 'تركيب الإكسسوار',
  FINAL_CHECK: 'الفحص النهائي',
  DELIVERY: 'التسليم والمرتجع',
};

const STAGE_RANK: Record<OrderStepType, number> = {
  PATTERN: 1,
  SAMPLE: 2,
  ACCESSORIES: 3,
  CLOTH: 4,
  CUTTING: 5,
  WORKSHOP: 6,
  IRONING: 7,
  ACCESSORY_FITTING: 8,
  FINAL_CHECK: 9,
  DELIVERY: 10,
};

export function computeOrderTracking(order: {
  steps: Array<{
    type: OrderStepType;
    status: OrderStepStatus;
    sortOrder: number;
  }>;
  lines: Array<{
    color: string;
    size: string;
    orderedQty: number;
    cuttingRecords: Array<{ quantity: number }>;
    ironingRecords: Array<{ quantity: number }>;
    accessoryFittingRecords: Array<{ quantity: number }>;
    qualityChecks: Array<{ passedQty: number; rejectedQty: number }>;
  }>;
  holds: Array<{
    stage: OrderStepType;
    quantity: number;
    reason: string;
    status: HoldStatus;
    orderLine: { color: string; size: string };
  }>;
  workshopBatches: Array<{
    sentQty: number;
    workshop: { name: string };
    orderLine: { color: string; size: string };
    receipts: Array<{ quantity: number }>;
  }>;
}): OrderTracking {
  const sortedSteps = [...order.steps].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );

  // 1. Determine current stage
  const inProgressSteps = sortedSteps.filter(
    (s) => s.status === OrderStepStatus.IN_PROGRESS,
  );

  const currentStepObj =
    inProgressSteps.length > 0
      ? inProgressSteps[inProgressSteps.length - 1]
      : (sortedSteps.find(
          (s) =>
            s.status === OrderStepStatus.BLOCKED ||
            s.status === OrderStepStatus.NOT_STARTED,
        ) ?? null);

  const currentStep = currentStepObj?.type ?? null;
  const currentStatus: OrderTracking['currentStatus'] = !currentStepObj
    ? 'COMPLETED'
    : currentStepObj.status === OrderStepStatus.IN_PROGRESS
      ? 'IN_PROGRESS'
      : currentStepObj.status === OrderStepStatus.BLOCKED
        ? 'BLOCKED'
        : 'NOT_STARTED';

  const currentIdx = currentStepObj
    ? sortedSteps.findIndex((s) => s.type === currentStepObj.type)
    : sortedSteps.length;

  const currentRank = currentStep ? STAGE_RANK[currentStep] : 11;

  // 2. Collect pending / missing items from earlier stages
  const pendingItems: TrackingPendingItem[] = [];

  // A. Earlier steps in custom sortOrder that are not DONE/SKIPPED
  for (let i = 0; i < currentIdx; i++) {
    const step = sortedSteps[i];
    if (
      step.status !== OrderStepStatus.DONE &&
      step.status !== OrderStepStatus.SKIPPED
    ) {
      pendingItems.push({
        step: step.type,
        type: 'STEP_INCOMPLETE',
        message: `${STEP_LABELS_AR[step.type]} لم تكتمل بعد`,
      });
    }
  }

  // B. Open holds
  for (const h of order.holds) {
    if (h.status === HoldStatus.OPEN) {
      pendingItems.push({
        step: h.stage,
        type: 'HOLD',
        qty: h.quantity,
        message: `معلق في ${STEP_LABELS_AR[h.stage]}: ${h.quantity} × ${h.orderLine.color} (${h.orderLine.size}) — ${h.reason}`,
      });
    }
  }

  // C. Uncut pieces (if past CUTTING)
  if (currentRank > STAGE_RANK.CUTTING) {
    for (const line of order.lines) {
      const cutQty = line.cuttingRecords.reduce((s, r) => s + r.quantity, 0);
      const remaining = line.orderedQty - cutQty;
      if (remaining > 0) {
        pendingItems.push({
          step: OrderStepType.CUTTING,
          type: 'UNCUT',
          qty: remaining,
          message: `القص: متبقي ${remaining} قطعة من ${line.color} (${line.size})`,
        });
      }
    }
  }

  // D. Pieces still at external workshops (if past WORKSHOP)
  if (currentRank > STAGE_RANK.WORKSHOP) {
    for (const batch of order.workshopBatches) {
      const received = batch.receipts.reduce((s, r) => s + r.quantity, 0);
      const remaining = batch.sentQty - received;
      if (remaining > 0) {
        pendingItems.push({
          step: OrderStepType.WORKSHOP,
          type: 'AT_WORKSHOP',
          qty: remaining,
          message: `المشغل (${batch.workshop.name}): متبقي ${remaining} قطعة من ${batch.orderLine.color} (${batch.orderLine.size})`,
        });
      }
    }
  }

  // E. Ironed / fitted pieces not yet inspected (if at or past DELIVERY)
  if (currentRank >= STAGE_RANK.DELIVERY) {
    for (const line of order.lines) {
      const ironed = line.ironingRecords.reduce((s, r) => s + r.quantity, 0);
      const fitted = line.accessoryFittingRecords.reduce(
        (s, r) => s + r.quantity,
        0,
      );
      const readyForQc = Math.max(ironed, fitted);
      const inspected = line.qualityChecks.reduce(
        (s, q) => s + q.passedQty + q.rejectedQty,
        0,
      );
      const uninspected = readyForQc - inspected;
      if (uninspected > 0) {
        pendingItems.push({
          step: OrderStepType.FINAL_CHECK,
          type: 'UNINSPECTED',
          qty: uninspected,
          message: `الفحص النهائي: ${uninspected} قطعة من ${line.color} (${line.size}) بانتظار الفحص`,
        });
      }
    }
  }

  return {
    currentStep,
    currentStatus,
    hasPendingFromPrevious: pendingItems.length > 0,
    pendingCount: pendingItems.length,
    pendingItems,
  };
}
