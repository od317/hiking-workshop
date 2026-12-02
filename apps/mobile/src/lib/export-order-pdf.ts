// ─────────────────────────────────────────────────────────────────────────────
// 1) IMPORTS
// ─────────────────────────────────────────────────────────────────────────────
import { Platform } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy"; // Expo SDK 54+. For older, use "expo-file-system"

import {
  Attachment,
  FulfillmentSummary,
  OrderDetail,
  OrderMaterial,
  OrderStep,
  OrderStepStatus,
  OrderStepType,
  ProductionBoard,
  WorkshopBatch,
} from "@/lib/api";
import { API_URL, apiFetch } from "@/lib/api-client";
import { getOrderStatus, STATUS_META } from "@/lib/order-status";
import { STATUS_LABELS, STEP_LABELS } from "@/lib/step-labels";

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────
interface DeliveryRecord {
  id: string;
  note?: string | null;
  createdAt: string;
  items: Array<{ id: string; orderLineId: string; quantity: number }>;
}

interface ReturnRecord {
  id: string;
  reason?: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    orderLineId: string;
    quantity: number;
    disposition: "RESTOCK" | "REPAIR" | "WRITE_OFF";
    note?: string | null;
  }>;
}

type FullFulfillmentSummary = FulfillmentSummary & {
  deliveries?: DeliveryRecord[];
  returns?: ReturnRecord[];
};

interface PhotoItem {
  src: string;
  caption?: string;
}

interface OrderExportBundle {
  order: OrderDetail;
  fabrics: OrderMaterial[];
  accessories: OrderMaterial[];
  board: ProductionBoard | null;
  batches: WorkshopBatch[];
  fulfillment: FullFulfillmentSummary | null;
  patternPhotos: Record<string, PhotoItem[]>;
  samplePhotos: Record<string, PhotoItem[]>;
  fabricPhotos: Record<string, PhotoItem[]>;
  accessoryPhotos: Record<string, PhotoItem[]>;
}

export type PdfExportMode = "share" | "save";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS & HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const SAMPLE_STATUS_AR: Record<"PENDING" | "APPROVED" | "REJECTED", string> = {
  PENDING: "قيد الانتظار",
  APPROVED: "مقبولة",
  REJECTED: "مرفوضة",
};

const DISPOSITION_AR: Record<"RESTOCK" | "REPAIR" | "WRITE_OFF", string> = {
  RESTOCK: "إعادة للمخزون",
  REPAIR: "إصلاح",
  WRITE_OFF: "تالف",
};

const pad = (n: number) => String(n).padStart(2, "0");

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtNum(v: string | number | null | undefined): string {
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : "0";
}

function fmtDate(iso?: string | null, withTime = false): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (!withTime) return date;
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function resolveUrl(url: string): string {
  return url.startsWith("http") ? url : `${API_URL}${url}`;
}

function getAttachmentUrl(
  att?: { id: string; url?: string } | null,
): string | null {
  if (!att) return null;
  if (att.url) return resolveUrl(att.url);
  return `${API_URL}/attachments/${att.id}/file`;
}

/** Order numbers can contain Arabic letters or slashes; keep the file name safe. */
function safeFileName(value: string, fallback: string): string {
  const cleaned = value
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

/** Converts a remote image URL into a base64 data URI for reliable PDF rendering. */
async function toDataUri(url: string): Promise<string> {
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

async function fetchEntityPhotos(
  entityType: "PATTERN" | "SAMPLE" | "ORDER_MATERIAL",
  entityId: string,
): Promise<string[]> {
  try {
    const list = await apiFetch<Attachment[]>(
      `/attachments?entityType=${entityType}&entityId=${entityId}`,
    );
    return list.map((a) => resolveUrl(a.url));
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// FILE SYSTEM & SHARING HELPERS
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Android only: lets the user pick a folder (Documents, Downloads subfolder, SD card…)
 * and writes the PDF there. Returns false if the user cancels the picker.
 */
async function saveToAndroidFolder(
  fileUri: string,
  fileName: string,
): Promise<boolean> {
  const SAF = FileSystem.StorageAccessFramework;
  // Request permission to access a directory chosen by the user
  const perm = await SAF.rpZEAWYtiB6bJ16NuLbGCc6CZ6jJdKfb63();
  if (!perm.granted) return false;

  const base64 = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const destUri = await SAF.createFileAsync(
    perm.directoryUri,
    fileName.replace(/\.pdf$/i, ""),
    "application/pdf",
  );
  await FileSystem.writeAsStringAsync(destUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return true;
}

async function shareFile(fileUri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("المشاركة غير متاحة على هذا الجهاز");
  }
  await Sharing.shareAsync(fileUri, {
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf", // iOS
    dialogTitle: "تصدير الطلب", // Android
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML RENDERERS
// ─────────────────────────────────────────────────────────────────────────────
function renderPhotoGrid(photos: PhotoItem[]): string {
  if (photos.length === 0) return "";
  return `
    <div class="photo-grid">
      ${photos
        .map(
          (p) => `
        <div class="photo-item">
          <img src="${esc(p.src)}" alt="" />
          ${p.caption ? `<div class="photo-caption">${esc(p.caption)}</div>` : ""}
        </div>`,
        )
        .join("")}
    </div>`;
}

function statusPillClass(status: OrderStepStatus): string {
  switch (status) {
    case "DONE":
      return "pill-ok";
    case "IN_PROGRESS":
      return "pill-wn";
    case "BLOCKED":
      return "pill-bad";
    default:
      return "pill-muted";
  }
}

function renderStepBody(step: OrderStep, bundle: OrderExportBundle): string {
  const {
    order,
    fabrics,
    accessories,
    board,
    batches,
    fulfillment,
    patternPhotos,
    samplePhotos,
    fabricPhotos,
    accessoryPhotos,
  } = bundle;

  if (step.status === "SKIPPED") {
    return `<p class="empty">تم تحديد هذه المرحلة كغير مطلوبة (متجاوزة).</p>`;
  }

  switch (step.type) {
    case "PATTERN": {
      if (order.patterns.length === 0) {
        return `<p class="empty">لا توجد نسخ باترون مسجلة.</p>`;
      }
      return order.patterns
        .map((p) => {
          const photos = patternPhotos[p.id] ?? [];
          return `
            <div class="subcard">
              <div class="subcard-head">
                <strong>نسخة #${p.versionNum}</strong>
                <span>${esc(p.designerName || "—")} · ${fmtDate(p.receivedAt, true)}</span>
              </div>
              ${p.note ? `<div class="note-line">ملاحظة: ${esc(p.note)}</div>` : ""}
              ${renderPhotoGrid(photos)}
            </div>`;
        })
        .join("");
    }

    case "SAMPLE": {
      if (order.samples.length === 0) {
        return `<p class="empty">لا توجد محاولات مساطر مسجلة.</p>`;
      }
      return order.samples
        .map((s) => {
          const photos = samplePhotos[s.id] ?? [];
          return `
            <div class="subcard">
              <div class="subcard-head">
                <strong>محاولة #${s.attemptNum} — ${SAMPLE_STATUS_AR[s.status]}</strong>
                <span>${fmtDate(s.createdAt)}</span>
              </div>
              ${s.note ? `<div class="note-line">ملاحظة الفحص: ${esc(s.note)}</div>` : ""}
              ${s.decisionNote ? `<div class="note-line">ملاحظة الزبون: ${esc(s.decisionNote)}</div>` : ""}
              ${renderPhotoGrid(photos)}
            </div>`;
        })
        .join("");
    }

    case "ACCESSORIES": {
      if (accessories.length === 0) {
        return `<p class="empty">لم يتم إضافة إكسسوارات لهذا الطلب.</p>`;
      }
      return accessories
        .map((om) => {
          const name = om.material?.name ?? om.customName ?? "إكسسوار";
          const breakdowns = om.breakdowns ?? [];
          const photos = accessoryPhotos[om.id] ?? [];
          const bdHtml =
            breakdowns.length > 0
              ? `<table>
                  <thead>
                    <tr>
                      <th>لون الإكسسوار</th>
                      <th>مرتبط بقماش</th>
                      <th>الكمية</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${breakdowns
                      .map(
                        (b) => `
                      <tr>
                        <td>${esc(b.color)}</td>
                        <td>${esc(b.clothColor || "غير مرتبط")}</td>
                        <td>${fmtNum(b.quantity)} ${esc(om.unit)}</td>
                      </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>`
              : "";
          return `
            <div class="subcard">
              <div class="subcard-head">
                <strong>${esc(name)}</strong>
                <span>الإجمالي: ${fmtNum(om.quantity)} ${esc(om.unit)}</span>
              </div>
              ${om.note ? `<div class="note-line">ملاحظة: ${esc(om.note)}</div>` : ""}
              ${renderPhotoGrid(photos)}
              ${bdHtml}
            </div>`;
        })
        .join("");
    }

    case "CLOTH": {
      if (fabrics.length === 0) {
        return `<p class="empty">لم يتم إضافة أقمشة لهذا الطلب.</p>`;
      }
      return fabrics
        .map((f) => {
          const name = f.material?.name ?? f.customName ?? "قماش";
          const breakdowns = f.breakdowns ?? [];
          const photos = fabricPhotos[f.id] ?? [];
          const bdHtml =
            breakdowns.length > 0
              ? `<table>
                  <thead>
                    <tr>
                      <th>اللون</th>
                      <th>المقاس</th>
                      <th>الكمية المطلوبة</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${breakdowns
                      .map(
                        (b) => `
                      <tr>
                        <td>${esc(b.color)}</td>
                        <td>${esc(b.size || "—")}</td>
                        <td>${fmtNum(b.quantity)}</td>
                      </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>`
              : "";
          return `
            <div class="subcard">
              <div class="subcard-head">
                <strong>${esc(name)}</strong>
                <span>الكمية: ${fmtNum(f.quantity)} ${esc(f.unit)}</span>
              </div>
              ${f.note ? `<div class="note-line">ملاحظة: ${esc(f.note)}</div>` : ""}
              ${renderPhotoGrid(photos)}
              ${bdHtml}
            </div>`;
        })
        .join("");
    }

    case "CUTTING": {
      const lines = board?.lines ?? [];
      if (lines.length === 0) {
        return `<p class="empty">لا توجد بنود إنتاج بعد.</p>`;
      }
      const rows = lines
        .map(
          (l) => `
          <tr>
            <td>${esc(l.color)}</td>
            <td>${esc(l.size)}</td>
            <td>${l.orderedQty}</td>
            <td>${l.cutQty}</td>
            <td>${l.remainingToCut}</td>
            <td>${l.openHoldQty}</td>
          </tr>`,
        )
        .join("");
      return `
        <div class="mini-kpi">
          <span>المطلوب: <b>${board?.totals.orderedQty ?? 0}</b></span>
          <span>المقصوص: <b>${board?.totals.cutQty ?? 0}</b></span>
          <span>المتبقي للقص: <b>${Math.max(0, (board?.totals.orderedQty ?? 0) - (board?.totals.cutQty ?? 0))}</b></span>
        </div>
        <table>
          <thead>
            <tr>
              <th>اللون</th>
              <th>المقاس</th>
              <th>المطلوب</th>
              <th>تم قصه</th>
              <th>المتبقي</th>
              <th>معلق/تعديل</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    case "WORKSHOP": {
      if (batches.length === 0) {
        return `<p class="empty">لم يتم إرسال دفعات للمشغل بعد.</p>`;
      }
      const sentSum = batches.reduce((s, b) => s + b.sentQty, 0);
      const recSum = batches.reduce((s, b) => s + b.receivedQty, 0);
      const remSum = batches.reduce((s, b) => s + b.remainingQty, 0);

      const rows = batches
        .map((b) => {
          const receiptsText =
            b.receipts && b.receipts.length > 0
              ? b.receipts
                  .map(
                    (r) =>
                      `${r.quantity} قطعة (${fmtDate(r.createdAt)})${r.note ? ` - ${esc(r.note)}` : ""}`,
                  )
                  .join("<br/>")
              : "—";
          return `
            <tr>
              <td>${esc(b.workshop.name)}</td>
              <td>${esc(b.orderLine.color)} - ${esc(b.orderLine.size)}</td>
              <td>${b.sentQty}</td>
              <td>${b.receivedQty}</td>
              <td>${b.remainingQty}</td>
              <td>${b.ratePerPieceMinor} ل.س</td>
              <td>${receiptsText}</td>
            </tr>`;
        })
        .join("");

      return `
        <div class="mini-kpi">
          <span>المرسل للمشغل: <b>${sentSum}</b></span>
          <span>المستلم: <b>${recSum}</b></span>
          <span>المتبقي في المشغل: <b>${remSum}</b></span>
        </div>
        <table>
          <thead>
            <tr>
              <th>المشغل</th>
              <th>اللون والمقاس</th>
              <th>مرسل</th>
              <th>مستلم</th>
              <th>متبقي</th>
              <th>أجر القطعة</th>
              <th>سجل الاستلام</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    case "IRONING":
    case "ACCESSORY_FITTING": {
      const lines = fulfillment?.lines ?? [];
      if (lines.length === 0) {
        return `<p class="empty">لا توجد بيانات قطع بعد.</p>`;
      }
      const isIroning = step.type === "IRONING";
      const rows = lines
        .map((l) => {
          const done = isIroning ? l.ironedQty : l.fittedQty;
          const avail = isIroning
            ? l.availableForIroningQty
            : l.availableForFittingQty;
          return `
            <tr>
              <td>${esc(l.color)}</td>
              <td>${esc(l.size)}</td>
              <td>${l.orderedQty}</td>
              <td>${l.workshopOutputQty}</td>
              <td>${done}</td>
              <td>${avail}</td>
            </tr>`;
        })
        .join("");
      return `
        <table>
          <thead>
            <tr>
              <th>اللون</th>
              <th>المقاس</th>
              <th>المطلوب</th>
              <th>المستلم من المشغل</th>
              <th>${isIroning ? "مكوي" : "تم التركيب"}</th>
              <th>متاح للتنفيذ</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    case "FINAL_CHECK": {
      const lines = fulfillment?.lines ?? [];
      if (lines.length === 0) {
        return `<p class="empty">لا توجد بيانات فحص بعد.</p>`;
      }
      const rows = lines
        .map(
          (l) => `
          <tr>
            <td>${esc(l.color)}</td>
            <td>${esc(l.size)}</td>
            <td>${l.orderedQty}</td>
            <td>${l.readyForQcQty}</td>
            <td>${l.qcPassedQty}</td>
            <td>${l.qcRejectedQty}</td>
          </tr>`,
        )
        .join("");
      return `
        <table>
          <thead>
            <tr>
              <th>اللون</th>
              <th>المقاس</th>
              <th>المطلوب</th>
              <th>بانتظار الفحص</th>
              <th>ناجح (جاهز)</th>
              <th>مرفوض (تعديل)</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    case "DELIVERY": {
      const lines = fulfillment?.lines ?? [];
      if (lines.length === 0) {
        return `<p class="empty">لا توجد بيانات تسليم بعد.</p>`;
      }
      const lineMap = new Map(lines.map((l) => [l.id, l]));

      const rows = lines
        .map(
          (l) => `
          <tr>
            <td>${esc(l.color)}</td>
            <td>${esc(l.size)}</td>
            <td>${l.orderedQty}</td>
            <td>${l.readyToDeliverQty}</td>
            <td>${l.deliveredQty}</td>
            <td>${l.returnedQty}</td>
          </tr>`,
        )
        .join("");

      const deliveries = fulfillment?.deliveries ?? [];
      const deliveriesHtml =
        deliveries.length > 0
          ? `<div class="sub-heading">سجل التسليمات (${deliveries.length})</div>
             <table>
               <thead>
                 <tr>
                   <th>التاريخ</th>
                   <th>القطع المسلمة</th>
                   <th>ملاحظة</th>
                 </tr>
               </thead>
               <tbody>
                 ${deliveries
                   .map((d) => {
                     const itemsDesc = d.items
                       .map((it) => {
                         const ln = lineMap.get(it.orderLineId);
                         return ln
                           ? `${esc(ln.color)} (${esc(ln.size)}): ${it.quantity}`
                           : `${it.quantity} قطعة`;
                       })
                       .join("، ");
                     return `
                       <tr>
                         <td>${fmtDate(d.createdAt, true)}</td>
                         <td>${itemsDesc}</td>
                         <td>${esc(d.note || "—")}</td>
                       </tr>`;
                   })
                   .join("")}
               </tbody>
             </table>`
          : "";

      const returns = fulfillment?.returns ?? [];
      const returnsHtml =
        returns.length > 0
          ? `<div class="sub-heading">سجل المرتجعات (${returns.length})</div>
             <table>
               <thead>
                 <tr>
                   <th>التاريخ</th>
                   <th>التفاصيل</th>
                   <th>السبب</th>
                 </tr>
               </thead>
               <tbody>
                 ${returns
                   .map((r) => {
                     const itemsDesc = r.items
                       .map((it) => {
                         const ln = lineMap.get(it.orderLineId);
                         const label = ln
                           ? `${esc(ln.color)} (${esc(ln.size)})`
                           : "بند";
                         return `${label}: ${it.quantity} (${DISPOSITION_AR[it.disposition]})${it.note ? ` - ${esc(it.note)}` : ""}`;
                       })
                       .join("<br/>");
                     return `
                       <tr>
                         <td>${fmtDate(r.createdAt, true)}</td>
                         <td>${itemsDesc}</td>
                         <td>${esc(r.reason || "—")}</td>
                       </tr>`;
                   })
                   .join("")}
               </tbody>
             </table>`
          : "";

      return `
        <table>
          <thead>
            <tr>
              <th>اللون</th>
              <th>المقاس</th>
              <th>المطلوب</th>
              <th>جاهز للتسليم</th>
              <th>تم تسليمه</th>
              <th>مرتجع</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        ${deliveriesHtml}
        ${returnsHtml}`;
    }

    default:
      return "";
  }
}

function buildOrderPdfHtml(bundle: OrderExportBundle): string {
  const { order, board } = bundle;
  const orderStatus = STATUS_META[getOrderStatus(order.steps)];
  const sortedSteps = [...order.steps].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  const doneSteps = sortedSteps.filter((s) => s.status === "DONE").length;
  const openHolds = board?.openHolds ?? [];
  const totalPieces = board?.totals.orderedQty ?? 0;

  const holdsSection =
    openHolds.length > 0
      ? `
      <section class="section hold-section">
        <div class="section-head">
          <h2>القطع المرتجعة للتعديل والمعلقات المفتوحة (${openHolds.length})</h2>
        </div>
        <table>
          <thead>
            <tr>
              <th>اللون والمقاس</th>
              <th>الكمية</th>
              <th>من مرحلة</th>
              <th>إلى مرحلة</th>
              <th>ملاحظة التعديل</th>
              <th>التاريخ</th>
            </tr>
          </thead>
          <tbody>
            ${openHolds
              .map(
                (h) => `
              <tr>
                <td>${esc(h.orderLine.color)} - ${esc(h.orderLine.size)}</td>
                <td><b>${h.quantity}</b></td>
                <td>${h.fromStage ? esc(STEP_LABELS[h.fromStage]) : "—"}</td>
                <td>${esc(STEP_LABELS[h.stage])}</td>
                <td>${esc(h.reason)}</td>
                <td>${fmtDate(h.createdAt)}</td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </section>`
      : "";

  const stepsHtml = sortedSteps
    .map((step, idx) => {
      const stageHolds = openHolds.filter((h) => h.stage === step.type);
      const stageHoldsHtml =
        stageHolds.length > 0
          ? `<div class="rework-box">
              <div class="rework-title">قطع مرتجعة للتعديل في هذه المرحلة (${stageHolds.length}):</div>
              ${stageHolds
                .map(
                  (h) => `
                <div class="rework-item">
                  • <b>${esc(h.orderLine.color)} (${esc(h.orderLine.size)})</b> — ${h.quantity} قطعة
                  ${h.fromStage ? `<span>(من ${esc(STEP_LABELS[h.fromStage])})</span>` : ""}:
                  ${esc(h.reason)}
                </div>`,
                )
                .join("")}
            </div>`
          : "";

      return `
        <section class="section">
          <div class="section-head">
            <h2>${idx + 1}. ${esc(STEP_LABELS[step.type as OrderStepType])}</h2>
            <span class="pill ${statusPillClass(step.status)}">${esc(STATUS_LABELS[step.status])}</span>
          </div>
          ${step.note?.trim() ? `<div class="step-note"><b>ملاحظة المرحلة:</b> ${esc(step.note.trim())}</div>` : ""}
          ${stageHoldsHtml}
          <div class="section-body">
            ${renderStepBody(step, bundle)}
          </div>
        </section>`;
    })
    .join("");

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0F1B3D;
      background: #FFFFFF;
      font-size: 11.5px;
      line-height: 1.55;
      direction: rtl;
    }
    .header {
      border: 1px solid #D0D8E8;
      border-top: 4px solid #2563EB;
      border-radius: 10px;
      padding: 14px 16px;
      background: #F3F7FF;
      margin-bottom: 14px;
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 10px;
    }
    .order-num {
      font-size: 18px;
      font-weight: 800;
      color: #2563EB;
      margin: 0;
    }
    .order-title {
      font-size: 14px;
      font-weight: 700;
      margin: 2px 0 0;
      color: #0F1B3D;
    }
    .export-meta {
      text-align: left;
      font-size: 10px;
      color: #6573A0;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 8px;
    }
    .info-box {
      background: #FFFFFF;
      border: 1px solid #D0D8E8;
      border-radius: 8px;
      padding: 7px 10px;
    }
    .info-label {
      font-size: 9.5px;
      color: #6573A0;
      display: block;
    }
    .info-val {
      font-size: 12px;
      font-weight: 700;
      color: #0F1B3D;
    }
    .order-note {
      margin-top: 10px;
      padding: 8px 10px;
      background: #FFFFFF;
      border-right: 3px solid #2563EB;
      border-radius: 6px;
      font-size: 11px;
      color: #3B4A72;
    }
    .section {
      border: 1px solid #D0D8E8;
      border-radius: 10px;
      margin-bottom: 12px;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .hold-section {
      border-color: #C81E1E;
    }
    .hold-section .section-head {
      background: #F8E4E4;
      color: #9F1D25;
    }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      background: #E8EFFD;
      border-bottom: 1px solid #D0D8E8;
    }
    .section-head h2 {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
    }
    .section-body {
      padding: 10px 12px;
    }
    .pill {
      display: inline-block;
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }
    .pill-ok { background: #E2F3EB; color: #0F9D58; }
    .pill-wn { background: #FAE5DD; color: #D9480F; }
    .pill-bad { background: #F8E4E4; color: #9F1D25; }
    .pill-muted { background: #FFFFFF; color: #6573A0; border: 1px solid #D0D8E8; }
    .step-note {
      margin: 8px 12px 0;
      padding: 6px 10px;
      background: #F3F7FF;
      border-radius: 6px;
      font-size: 10.5px;
      color: #3B4A72;
    }
    .rework-box {
      margin: 8px 12px 0;
      padding: 8px 10px;
      background: #F8E4E4;
      border: 1px solid #F2C6C6;
      border-radius: 6px;
      color: #9F1D25;
      font-size: 10.5px;
    }
    .rework-title { font-weight: 700; margin-bottom: 4px; }
    .rework-item { margin-top: 2px; }
    .mini-kpi {
      display: flex;
      gap: 16px;
      margin-bottom: 8px;
      font-size: 11px;
      color: #3B4A72;
    }
    .mini-kpi b { color: #0F1B3D; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      font-size: 10.5px;
    }
    th, td {
      border: 1px solid #D0D8E8;
      padding: 5px 7px;
      text-align: right;
      vertical-align: top;
    }
    th {
      background: #F3F7FF;
      color: #3B4A72;
      font-weight: 700;
    }
    .subcard {
      border: 1px solid #ECEDEF;
      border-radius: 8px;
      padding: 8px;
      margin-bottom: 8px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .subcard:last-child { margin-bottom: 0; }
    .subcard-head {
      display: flex;
      justify-content: space-between;
      font-size: 11.5px;
      margin-bottom: 4px;
    }
    .note-line {
      font-size: 10.5px;
      color: #6573A0;
      margin-bottom: 4px;
    }
    .sub-heading {
      font-weight: 700;
      font-size: 11px;
      color: #3B4A72;
      margin: 10px 0 4px;
    }
    .photo-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 6px 0;
    }
    .photo-item {
      width: 105px;
      border: 1px solid #D0D8E8;
      border-radius: 6px;
      overflow: hidden;
      background: #F3F7FF;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .photo-item img {
      display: block;
      width: 105px;
      height: 88px;
      object-fit: cover;
    }
    .photo-caption {
      padding: 3px 5px;
      font-size: 9px;
      color: #3B4A72;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .empty {
      margin: 0;
      color: #6573A0;
      font-size: 11px;
    }
    .footer {
      margin-top: 14px;
      text-align: center;
      font-size: 9.5px;
      color: #6573A0;
      border-top: 1px solid #ECEDEF;
      padding-top: 8px;
    }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-top">
      <div>
        <h1 class="order-num">تقرير الطلب ${esc(order.orderNumber)}</h1>
        <div class="order-title">${esc(order.title || "بدون عنوان")}</div>
      </div>
      <div class="export-meta">
        <div><span class="pill pill-muted">${esc(orderStatus.label)}</span></div>
        <div style="margin-top:4px;">تاريخ التصدير: ${fmtDate(new Date().toISOString(), true)}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-box">
        <span class="info-label">الزبون</span>
        <span class="info-val">${esc(order.customer.name)}</span>
        ${order.customer.phone ? `<span class="info-label">${esc(order.customer.phone)}</span>` : ""}
      </div>
      <div class="info-box">
        <span class="info-label">تاريخ الإنشاء</span>
        <span class="info-val">${fmtDate(order.createdAt)}</span>
      </div>
      <div class="info-box">
        <span class="info-label">الإنجاز والكمية</span>
        <span class="info-val">${doneSteps} / ${sortedSteps.length} مراحل · ${totalPieces} قطعة</span>
      </div>
    </div>

    ${order.note?.trim() ? `<div class="order-note"><b>ملاحظات الطلب:</b> ${esc(order.note.trim())}</div>` : ""}
  </header>

  ${holdsSection}
  ${stepsHtml}

  <footer class="footer">
    تم إنشاء هذا التقرير تلقائياً — الطلب ${esc(order.orderNumber)}
  </footer>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN EXPORT FUNCTION
// ─────────────────────────────────────────────────────────────────────────────
export async function exportOrderToPdf(
  orderId: string,
  mode: PdfExportMode = "share",
): Promise<void> {
  const [order, fabrics, accessories, board, batches, fulfillment] =
    await Promise.all([
      apiFetch<OrderDetail>(`/orders/${orderId}`),
      apiFetch<OrderMaterial[]>(
        `/orders/${orderId}/materials?kind=FABRIC`,
      ).catch(() => []),
      apiFetch<OrderMaterial[]>(
        `/orders/${orderId}/materials?kind=ACCESSORY`,
      ).catch(() => []),
      apiFetch<ProductionBoard>(`/orders/${orderId}/production`).catch(
        () => null,
      ),
      apiFetch<WorkshopBatch[]>(`/orders/${orderId}/workshop-batches`).catch(
        () => [],
      ),
      apiFetch<FullFulfillmentSummary>(`/orders/${orderId}/fulfillment`).catch(
        () => null,
      ),
    ]);

  // Fetch attachment URLs for patterns, samples, and fabrics in parallel
  const [patternUrlEntries, sampleUrlEntries, fabricUrlEntries] =
    await Promise.all([
      Promise.all(
        order.patterns.map(
          async (p) =>
            [p.id, await fetchEntityPhotos("PATTERN", p.id)] as const,
        ),
      ),
      Promise.all(
        order.samples.map(
          async (s) => [s.id, await fetchEntityPhotos("SAMPLE", s.id)] as const,
        ),
      ),
      Promise.all(
        fabrics.map(
          async (f) =>
            [f.id, await fetchEntityPhotos("ORDER_MATERIAL", f.id)] as const,
        ),
      ),
    ]);

  // Collect accessory breakdown photo URLs
  const accessoryRawEntries = accessories.map((om) => {
    const items: Array<{ url: string; caption?: string }> = [];
    for (const b of om.breakdowns ?? []) {
      const url = getAttachmentUrl(b.attachment);
      if (url) items.push({ url, caption: b.color });
    }
    return [om.id, items] as const;
  });

  // Deduplicate and convert all photo URLs to base64 data URIs in parallel
  const allUrls = new Set<string>();
  for (const [, urls] of patternUrlEntries) urls.forEach((u) => allUrls.add(u));
  for (const [, urls] of sampleUrlEntries) urls.forEach((u) => allUrls.add(u));
  for (const [, urls] of fabricUrlEntries) urls.forEach((u) => allUrls.add(u));
  for (const [, items] of accessoryRawEntries) {
    items.forEach((it) => allUrls.add(it.url));
  }

  const dataUriEntries = await Promise.all(
    [...allUrls].map(async (url) => [url, await toDataUri(url)] as const),
  );
  const dataUriMap = new Map(dataUriEntries);
  const resolveSrc = (url: string) => dataUriMap.get(url) ?? url;

  const patternPhotos: Record<string, PhotoItem[]> = {};
  for (const [id, urls] of patternUrlEntries) {
    patternPhotos[id] = urls.map((u) => ({ src: resolveSrc(u) }));
  }

  const samplePhotos: Record<string, PhotoItem[]> = {};
  for (const [id, urls] of sampleUrlEntries) {
    samplePhotos[id] = urls.map((u) => ({ src: resolveSrc(u) }));
  }

  const fabricPhotos: Record<string, PhotoItem[]> = {};
  for (const [id, urls] of fabricUrlEntries) {
    fabricPhotos[id] = urls.map((u) => ({ src: resolveSrc(u) }));
  }

  const accessoryPhotos: Record<string, PhotoItem[]> = {};
  for (const [id, items] of accessoryRawEntries) {
    accessoryPhotos[id] = items.map((it) => ({
      src: resolveSrc(it.url),
      caption: it.caption,
    }));
  }

  const html = buildOrderPdfHtml({
    order,
    fabrics,
    accessories,
    board,
    batches,
    fulfillment,
    patternPhotos,
    samplePhotos,
    fabricPhotos,
    accessoryPhotos,
  });

  // ── Web: browser print dialog (user can "Save as PDF") ─────────────────────
  if (Platform.OS === "web") {
    await Print.printAsync({ html });
    return;
  }

  // ── Native: render to a PDF file ───────────────────────────────────────────
  // A4 in points (72 dpi). Without this, iOS/Android use their own default page size.
  const { uri: tempUri } = await Print.printToFileAsync({
    html,
    width: 595,
    height: 842,
  });

  // The temp file has a random name and lives in the cache (can be cleared by the OS).
  // Move it to the app's document directory with a readable name so it's stable
  // and the share sheet / file picker shows "order-123.pdf" instead of a UUID.
  const fileName = `order-${safeFileName(order.orderNumber, order.id)}.pdf`;
  const fileUri = `${FileSystem.documentDirectory}${fileName}`;
  await FileSystem.deleteAsync(fileUri, { idempotent: true });
  await FileSystem.moveAsync({ from: tempUri, to: fileUri });

  // Android "download": let the user choose a folder and save the file there.
  if (mode === "save" && Platform.OS === "android") {
    await saveToAndroidFolder(fileUri, fileName);
    return;
  }

  // iOS (Share sheet → "Save to Files"), and Android "share".
  await shareFile(fileUri);
}
