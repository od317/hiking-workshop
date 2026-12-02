import {
  FulfillmentSummary,
  OrderStep,
  OrderStepType,
  ProductionBoard,
  WorkshopBatch,
} from "@/lib/api";
import { STEP_LABELS } from "@/lib/step-labels";

const BLOCKED_RETURN_TARGETS = new Set<OrderStepType>(["PATTERN", "SAMPLE"]);

export interface UpstreamPendingGroup {
  step: OrderStepType;
  label: string;
  summary: string;
  details: string[];
  hasRework: boolean;
}

/**
 * Valid earlier steps the user can send items back to.
 * Respects the order's actual step order, skips SKIPPED steps,
 * and always excludes PATTERN and SAMPLE.
 */
export function getSendBackTargets(
  steps: OrderStep[],
  currentType: OrderStepType,
): OrderStepType[] {
  const idx = steps.findIndex((s) => s.type === currentType);
  if (idx <= 0) return [];

  return steps
    .slice(0, idx)
    .filter(
      (s) => s.status !== "SKIPPED" && !BLOCKED_RETURN_TARGETS.has(s.type),
    )
    .map((s) => s.type);
}

/**
 * Computes what still needs to be completed in all steps before `currentType`.
 * Reports each piece at its exact bottleneck (no double counting) + open rework tickets.
 */
export function buildUpstreamPending(params: {
  steps: OrderStep[];
  currentType: OrderStepType;
  board?: ProductionBoard;
  batches?: WorkshopBatch[];
  fulfillment?: FulfillmentSummary;
}): UpstreamPendingGroup[] {
  const { steps, currentType, board, batches, fulfillment } = params;
  const currentIdx = steps.findIndex((s) => s.type === currentType);
  if (currentIdx <= 0) return [];

  const earlierSteps = steps
    .slice(0, currentIdx)
    .filter((s) => s.status !== "SKIPPED");

  const groups: UpstreamPendingGroup[] = [];
  const holds = board?.openHolds ?? [];

  for (const prev of earlierSteps) {
    // IRONING and ACCESSORY_FITTING are parallel stages, not prerequisites of each other
    if (
      (currentType === "ACCESSORY_FITTING" && prev.type === "IRONING") ||
      (currentType === "IRONING" && prev.type === "ACCESSORY_FITTING")
    ) {
      continue;
    }

    const stageHolds = holds.filter((h) => h.stage === prev.type);
    const holdDetails = stageHolds.map(
      (h) =>
        `مرتجع للتعديل: ${h.quantity} قطعة (${h.orderLine.color} - ${h.orderLine.size}) — ${h.reason}`,
    );
    const holdTotal = stageHolds.reduce((s, h) => s + h.quantity, 0);

    const summaryParts: string[] = [];
    const details: string[] = [];

    // 1. Task stages (PATTERN, SAMPLE, ACCESSORIES, CLOTH)
    if (
      prev.type === "PATTERN" ||
      prev.type === "SAMPLE" ||
      prev.type === "ACCESSORIES" ||
      prev.type === "CLOTH"
    ) {
      if (prev.status !== "DONE") {
        summaryParts.push("المرحلة لم تكتمل بعد");
      }
    }

    // 2. CUTTING
    if (prev.type === "CUTTING" && board) {
      let uncutTotal = 0;
      for (const l of board.lines) {
        if (l.remainingToCut > 0) {
          uncutTotal += l.remainingToCut;
          details.push(
            `${l.color} (${l.size}): متبقي ${l.remainingToCut} قطعة للقص`,
          );
        }
      }
      if (uncutTotal > 0) {
        summaryParts.push(`متبقي ${uncutTotal} قطعة لم تُقص بعد`);
      }
    }

    // 3. WORKSHOP
    if (prev.type === "WORKSHOP" && board) {
      const sentByLine = new Map<string, number>();
      let inWorkshopTotal = 0;

      for (const b of batches ?? []) {
        sentByLine.set(
          b.orderLineId,
          (sentByLine.get(b.orderLineId) ?? 0) + b.sentQty,
        );
        if (b.remainingQty > 0) {
          inWorkshopTotal += b.remainingQty;
          details.push(
            `${b.workshop.name} — ${b.orderLine.color} (${b.orderLine.size}): ${b.remainingQty} قطعة لم تُستلم`,
          );
        }
      }

      let notSentTotal = 0;
      for (const l of board.lines) {
        const sent = sentByLine.get(l.id) ?? 0;
        const waitingToSend = Math.max(0, l.cutQty - sent);
        if (waitingToSend > 0) {
          notSentTotal += waitingToSend;
          details.push(
            `${l.color} (${l.size}): ${waitingToSend} قطعة مقصوصة لم تُرسل للمشغل`,
          );
        }
      }

      if (notSentTotal > 0) {
        summaryParts.push(`${notSentTotal} قطعة لم تُرسل للمشغل`);
      }
      if (inWorkshopTotal > 0) {
        summaryParts.push(`${inWorkshopTotal} قطعة في المشغل لم تُستلم`);
      }
    }

    // 4. IRONING
    if (prev.type === "IRONING" && fulfillment) {
      let waitingTotal = 0;
      for (const l of fulfillment.lines) {
        if (l.availableForIroningQty > 0) {
          waitingTotal += l.availableForIroningQty;
          details.push(
            `${l.color} (${l.size}): ${l.availableForIroningQty} قطعة بانتظار الكوي`,
          );
        }
      }
      if (waitingTotal > 0) {
        summaryParts.push(`${waitingTotal} قطعة بانتظار الكوي`);
      }
    }

    // 5. ACCESSORY_FITTING
    if (prev.type === "ACCESSORY_FITTING" && fulfillment) {
      let waitingTotal = 0;
      for (const l of fulfillment.lines) {
        if (l.availableForFittingQty > 0) {
          waitingTotal += l.availableForFittingQty;
          details.push(
            `${l.color} (${l.size}): ${l.availableForFittingQty} قطعة بانتظار تركيب الإكسسوارات`,
          );
        }
      }
      if (waitingTotal > 0) {
        summaryParts.push(`${waitingTotal} قطعة بانتظار التركيب`);
      }
    }

    // 6. FINAL_CHECK
    if (prev.type === "FINAL_CHECK" && fulfillment) {
      let waitingTotal = 0;
      for (const l of fulfillment.lines) {
        if (l.readyForQcQty > 0) {
          waitingTotal += l.readyForQcQty;
          details.push(
            `${l.color} (${l.size}): ${l.readyForQcQty} قطعة بانتظار الفحص النهائي`,
          );
        }
      }
      if (waitingTotal > 0) {
        summaryParts.push(`${waitingTotal} قطعة بانتظار الفحص النهائي`);
      }
    }

    if (holdTotal > 0) {
      summaryParts.push(`${holdTotal} قطعة مرتجعة للتعديل`);
      details.push(...holdDetails);
    }

    if (summaryParts.length > 0) {
      groups.push({
        step: prev.type,
        label: STEP_LABELS[prev.type],
        summary: summaryParts.join(" · "),
        details,
        hasRework: holdTotal > 0,
      });
    }
  }

  return groups;
}
