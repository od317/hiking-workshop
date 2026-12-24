import { OrderStepType } from "@/lib/api";
import { apiFetch } from "@/lib/api-client";

export type BackfillPreviewMode =
  "BACKFILL" | "SEND_ONLY" | "READY_ONLY" | "COMPLETE_TARGET";

export interface StepBackfillRequest {
  targetStep: OrderStepType;
  ironingSubStage?: "IRONING" | "PACKAGING";
  orderLineId?: string;
  color?: string;
  size?: string;
  quantity: number;
  workshopId?: string;
  workshopRatePerPieceMinor?: number;
  note?: string;
  completeTargetStep?: boolean;
}

export interface BackfillStepPreviewItem {
  step: OrderStepType;
  subStage?: "IRONING" | "PACKAGING";
  label: string;
  currentQty: number;
  addedQty: number;
  afterQty: number;
  isTarget: boolean;
  mode: BackfillPreviewMode;
  workshopNewBatchQty?: number;
  workshopTransferOnlyQty?: number;
}

export interface StepBackfillPreviewResponse {
  orderId: string;
  targetStep: OrderStepType;
  ironingSubStage: "IRONING" | "PACKAGING";
  willCreateLine: boolean;
  line: {
    id: string | null;
    color: string;
    size: string;
    orderedQty: number;
  };
  quantity: number;
  needsWorkshopSelection: boolean;
  stepsToUpdate: BackfillStepPreviewItem[];
  skippedSteps: Array<{ step: OrderStepType; label: string }>;
  warnings: string[];
}

export interface StepBackfillCommitResponse {
  backfillGroupId: string;
  orderLineId: string;
  applied: BackfillStepPreviewItem[];
}

export function previewStepBackfill(
  orderId: string,
  body: StepBackfillRequest,
) {
  return apiFetch<StepBackfillPreviewResponse>(
    `/orders/${orderId}/backfill/preview`,
    { method: "POST", body },
  );
}

export function commitStepBackfill(orderId: string, body: StepBackfillRequest) {
  return apiFetch<StepBackfillCommitResponse>(
    `/orders/${orderId}/backfill/commit`,
    { method: "POST", body },
  );
}

export function undoStepBackfill(orderId: string, backfillGroupId: string) {
  return apiFetch(`/orders/${orderId}/backfill/${backfillGroupId}`, {
    method: "DELETE",
  });
}
