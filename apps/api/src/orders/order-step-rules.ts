import { OrderStepStatus, OrderStepType } from '@prisma/client';

export const ALL_ORDER_STEPS: OrderStepType[] = [
  OrderStepType.PATTERN,
  OrderStepType.SAMPLE,
  OrderStepType.ACCESSORIES,
  OrderStepType.CLOTH,
  OrderStepType.CUTTING,
  OrderStepType.WORKSHOP,
  OrderStepType.IRONING,
  OrderStepType.ACCESSORY_FITTING,
  OrderStepType.FINAL_CHECK,
  OrderStepType.DELIVERY,
];

/**
 * No prerequisites are enforced any more.
 *
 * Any step can be moved to IN_PROGRESS or DONE at any time, regardless of the
 * status of earlier steps. This lets operators start a downstream stage (e.g.
 * CUTTING) while an upstream stage (e.g. SAMPLE / CLOTH) is still in progress,
 * which the workshop actually needs.
 *
 * Kept as a no-op so existing callers (`updateStep`, etc.) don't need to
 * change signature.
 */
export function findUnmetDependencies(
  _targetStep: OrderStepType,
  _targetStatus: OrderStepStatus,
  _currentSteps: Array<{ type: OrderStepType; status: OrderStepStatus }>,
): OrderStepType[] {
  return [];
}
