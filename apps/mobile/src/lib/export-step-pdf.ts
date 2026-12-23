import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { OrderStepType } from "@/lib/api";
import { API_URL, ApiError, apiFetch } from "@/lib/api-client";
import { tokenStorage } from "@/lib/token-storage";

export interface StepPdfOptionItem {
  value: string;
  label: string;
}

export interface StepPdfOptionsResponse {
  orderId: string;
  orderNumber: string;
  stepType: OrderStepType;
  stepLabel: string;
  hasStepNote: boolean;
  openHoldsCount: number;
  colors: string[];
  sizes: string[];
  workshops: StepPdfOptionItem[];
  sections: StepPdfOptionItem[];
  fabrics: StepPdfOptionItem[];
  accessories: StepPdfOptionItem[];
  patterns: StepPdfOptionItem[];
  samples: StepPdfOptionItem[];
  sampleStatuses: StepPdfOptionItem[];
  ironingStages: StepPdfOptionItem[];
}

export interface ExportStepPdfPayload {
  colors?: string[];
  sizes?: string[];
  workshopIds?: string[];
  sections?: Array<"SEWING" | "BUTTONHOLES">;
  batchStatus?: "ALL" | "OPEN" | "COMPLETED";
  fabricIds?: string[];
  accessoryIds?: string[];
  patternIds?: string[];
  sampleIds?: string[];
  sampleStatuses?: Array<"PENDING" | "APPROVED" | "REJECTED">;
  ironingStages?: Array<"IRONING" | "PACKAGING">;
  includeStepNote?: boolean;
  includeHolds?: boolean;
  includePhotos?: boolean;
  includeFiles?: boolean;
  includeDimensions?: boolean;
  includeNotes?: boolean;
  includeRollColumns?: boolean;
  includeCompleted?: boolean;
  includeDoneSummary?: boolean;
  includeDates?: boolean;
  includeWorkshopSummary?: boolean;
  includeRejected?: boolean;
  includeDeliverySummary?: boolean;
  includeDeliveryLogs?: boolean;
  includeReturnLogs?: boolean;
  includeOnlyIncomplete?: boolean;
}

export function fetchStepPdfOptions(orderId: string, stepType: OrderStepType) {
  return apiFetch<StepPdfOptionsResponse>(
    `/orders/${orderId}/steps/${stepType}/pdf-options`,
  );
}

function parseFileName(disposition: string | null, fallback: string): string {
  if (disposition) {
    const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8?.[1]) {
      try {
        return decodeURIComponent(utf8[1]).replace(/[\\/:*?"<>|]+/g, "_");
      } catch {
        // fallback below
      }
    }
    const basic = disposition.match(/filename="([^"]+)"/i);
    if (basic?.[1]) return basic[1].replace(/[\\/:*?"<>|]+/g, "_");
  }
  return fallback;
}

export async function exportStepToPdf(
  orderId: string,
  stepType: OrderStepType,
  payload: ExportStepPdfPayload,
) {
  const token = await tokenStorage.getAccessToken();
  const res = await fetch(
    `${API_URL}/orders/${orderId}/steps/${stepType}/pdf`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    },
  );

  if (!res.ok) {
    let message = "تعذر إنشاء ملف PDF للمرحلة";
    try {
      const errJson = (await res.json()) as { message?: string | string[] };
      if (Array.isArray(errJson.message)) message = errJson.message.join("، ");
      else if (errJson.message) message = errJson.message;
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(res.status, message);
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  const fileName = parseFileName(
    res.headers.get("content-disposition"),
    `order-${stepType.toLowerCase()}.pdf`,
  );

  const dest = new File(Paths.cache, fileName);
  dest.create({ overwrite: true });
  dest.write(bytes);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(dest.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: fileName,
    });
  }
  return dest.uri;
}
