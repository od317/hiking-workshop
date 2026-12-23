import type { ScanResult } from "./readSheet";
import { scanDebug, scanDebugError } from "./scan-debug";

export type ScanBreakdownDraft = {
  color: string;
  size: string;
  quantity: number;
};

export type ScanFormDraft = {
  fabricName?: string;
  breakdowns?: ScanBreakdownDraft[];
  accessoryName?: string;
  unit?: string;
};

export type ScanFormPrefill = {
  draft: ScanFormDraft | null;
  error?: string;
};

export type ReviewableScanResult = Extract<
  ScanResult,
  { verdict: "ok" | "review" }
>;

export type ScanReviewSelections = {
  selectedFabricId: string | null;
  selectedMatrixIds: string[];
  selectedAccessoryIds: string[];
  selectedUnitId: string | null;
  quantities: Record<string, string>;
};

export type PendingModelScan = {
  result: ReviewableScanResult;
  selections: ScanReviewSelections;
};

let pendingModelScan: PendingModelScan | null = null;

export function setPendingModelScan(scan: PendingModelScan) {
  pendingModelScan = scan;
}

export function takePendingModelScan(): PendingModelScan | null {
  const scan = pendingModelScan;
  pendingModelScan = null;
  return scan;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBreakdown(value: unknown): value is ScanBreakdownDraft {
  return (
    isRecord(value) &&
    typeof value.color === "string" &&
    typeof value.size === "string" &&
    typeof value.quantity === "number" &&
    Number.isFinite(value.quantity)
  );
}

export function readScanFormPrefill(
  value: string | undefined,
  disabled: boolean,
): ScanFormPrefill {
  if (!value || disabled) return { draft: null };
  try {
    const draft = parseScanFormDraft(value);
    scanDebug("prefill.loaded", {
      target: draft.fabricName ? "fabric" : "accessory",
      hasFabric: Boolean(draft.fabricName),
      hasAccessory: Boolean(draft.accessoryName),
      hasUnit: Boolean(draft.unit),
      breakdownCount: draft.breakdowns?.length ?? 0,
    });
    return { draft };
  } catch (error) {
    scanDebugError("prefill.invalid", error);
    return {
      draft: null,
      error: error instanceof Error ? error.message : "بيانات المسح غير صالحة",
    };
  }
}

export function parseScanFormDraft(value: string): ScanFormDraft {
  const parsed: unknown = JSON.parse(value);
  if (!isRecord(parsed)) {
    throw new Error("بيانات المسح غير صالحة");
  }

  const { fabricName, accessoryName, unit } = parsed;
  const rawBreakdowns = parsed.breakdowns;
  if (
    rawBreakdowns !== undefined &&
    (!Array.isArray(rawBreakdowns) || !rawBreakdowns.every(isBreakdown))
  ) {
    throw new Error("بيانات المقاسات والكميات غير صالحة");
  }
  if (
    (fabricName !== undefined && typeof fabricName !== "string") ||
    (accessoryName !== undefined && typeof accessoryName !== "string") ||
    (unit !== undefined && typeof unit !== "string")
  ) {
    throw new Error("بيانات المادة غير صالحة");
  }

  return {
    fabricName,
    breakdowns: rawBreakdowns,
    accessoryName,
    unit,
  };
}
