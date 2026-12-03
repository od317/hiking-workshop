import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
  HoldStatus,
  OrderStepStatus,
  OrderStepType,
  ReturnDisposition,
} from '@prisma/client';
import puppeteer from 'puppeteer';
import { PrismaService } from '../prisma/prisma.service';

const STEP_LABELS: Record<OrderStepType, string> = {
  PATTERN: 'الباترون',
  SAMPLE: 'المسطرة',
  ACCESSORIES: 'الإكسسوارات',
  CLOTH: 'القماش',
  CUTTING: 'القص',
  WORKSHOP: 'الخياطة والتجميع',
  IRONING: 'الكوي',
  ACCESSORY_FITTING: 'تركيب الإكسسوارات',
  FINAL_CHECK: 'الفحص النهائي',
  DELIVERY: 'التسليم والمرتجع',
};

const STATUS_LABELS: Record<OrderStepStatus, string> = {
  NOT_STARTED: 'لم يبدأ',
  IN_PROGRESS: 'قيد العمل',
  DONE: 'مكتمل',
  BLOCKED: 'متوقف',
  SKIPPED: 'متجاوز',
};

const SAMPLE_STATUS_AR: Record<string, string> = {
  PENDING: 'قيد الانتظار',
  APPROVED: 'مقبولة',
  REJECTED: 'مرفوضة',
};

const DISPOSITION_AR: Record<ReturnDisposition, string> = {
  RESTOCK: 'إعادة للمخزون',
  REPAIR: 'إصلاح',
  WRITE_OFF: 'تالف',
};

const pad = (n: number) => String(n).padStart(2, '0');

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : '0';
}

function fmtDate(iso?: Date | string | null, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (!withTime) return date;
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusPillClass(status: OrderStepStatus): string {
  switch (status) {
    case OrderStepStatus.DONE:
      return 'pill-ok';
    case OrderStepStatus.IN_PROGRESS:
      return 'pill-wn';
    case OrderStepStatus.BLOCKED:
      return 'pill-bad';
    default:
      return 'pill-muted';
  }
}

@Injectable()
export class OrderPdfService {
  constructor(private readonly prisma: PrismaService) {}

  private async fileToDataUri(fileKey?: string | null): Promise<string | null> {
    if (!fileKey) return null;
    try {
      const uploadDir =
        process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads');
      const fullPath = path.join(uploadDir, path.basename(fileKey));
      const buf = await fs.readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      const mime =
        ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : 'image/jpeg';
      return `data:${mime};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  }

  /**
   * Sanitizes a raw string into a safe file name (max 80 chars).
   * Falls back to the provided fallback if the result is empty.
   */
  private toSafeFileName(raw?: string | null, fallback = 'order'): string {
    const cleaned = (raw ?? '')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return (cleaned || fallback).slice(0, 80);
  }

  async generateOrderPdf(
    orderId: string,
  ): Promise<{ buffer: Buffer; orderNumber: string; fileBaseName: string }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: {
        customer: true,
        steps: { orderBy: { sortOrder: 'asc' } },
        patterns: {
          where: { deletedAt: null },
          orderBy: { versionNum: 'desc' },
        },
        samples: {
          where: { deletedAt: null },
          orderBy: { attemptNum: 'desc' },
        },
        holds: {
          where: { status: HoldStatus.OPEN },
          include: { orderLine: { select: { color: true, size: true } } },
          orderBy: { createdAt: 'desc' },
        },
        lines: {
          orderBy: [{ color: 'asc' }, { size: 'asc' }],
          include: {
            cuttingRecords: { select: { quantity: true } },
            workshopBatches: {
              include: {
                workshop: { select: { name: true } },
                orderLine: { select: { color: true, size: true } },
                receipts: { orderBy: { createdAt: 'desc' } },
              },
              orderBy: { createdAt: 'desc' },
            },
            ironingRecords: { select: { quantity: true } },
            accessoryFittingRecords: { select: { quantity: true } },
            qualityChecks: { select: { passedQty: true, rejectedQty: true } },
            deliveryItems: { select: { quantity: true } },
            returnItems: { select: { quantity: true } },
          },
        },
        deliveries: {
          orderBy: { createdAt: 'desc' },
          include: { items: true },
        },
        returns: {
          orderBy: { createdAt: 'desc' },
          include: { items: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('الطلب غير موجود');
    }

    const materials = await this.prisma.orderMaterial.findMany({
      where: { orderId },
      include: {
        material: { select: { name: true, unit: true } },
        customAttachment: { select: { key: true } },
        breakdowns: {
          include: { attachment: { select: { key: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const fabrics = materials.filter((m) => m.kind === 'FABRIC');
    const accessories = materials.filter((m) => m.kind === 'ACCESSORY');

    const [patternLinks, sampleLinks] = await Promise.all([
      this.prisma.patternAttachment.findMany({
        where: { patternId: { in: order.patterns.map((p) => p.id) } },
        include: { attachment: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.sampleAttachment.findMany({
        where: { sampleId: { in: order.samples.map((s) => s.id) } },
        include: { attachment: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const allKeys = new Set<string>();
    for (const l of patternLinks)
      if (l.attachment?.key) allKeys.add(l.attachment.key);
    for (const l of sampleLinks)
      if (l.attachment?.key) allKeys.add(l.attachment.key);
    for (const f of fabrics)
      if (f.customAttachment?.key) allKeys.add(f.customAttachment.key);
    for (const f of fabrics) {
      for (const b of f.breakdowns) {
        if (b.attachment?.key) allKeys.add(b.attachment.key);
      }
    }

    const uriEntries = await Promise.all(
      [...allKeys].map(async (k) => [k, await this.fileToDataUri(k)] as const),
    );
    const uriByKey = new Map<string, string>();
    for (const [k, uri] of uriEntries) {
      if (uri) uriByKey.set(k, uri);
    }

    const patternPhotoMap = new Map<string, string[]>();
    for (const l of patternLinks) {
      const uri = l.attachment?.key
        ? uriByKey.get(l.attachment.key)
        : undefined;
      if (!uri) continue;
      const arr = patternPhotoMap.get(l.patternId) ?? [];
      arr.push(uri);
      patternPhotoMap.set(l.patternId, arr);
    }

    const samplePhotoMap = new Map<string, string[]>();
    for (const l of sampleLinks) {
      const uri = l.attachment?.key
        ? uriByKey.get(l.attachment.key)
        : undefined;
      if (!uri) continue;
      const arr = samplePhotoMap.get(l.sampleId) ?? [];
      arr.push(uri);
      samplePhotoMap.set(l.sampleId, arr);
    }

    const fabricPhotoMap = new Map<string, string[]>();
    for (const f of fabrics) {
      const imgs: string[] = [];
      if (f.customAttachment?.key) {
        const uri = uriByKey.get(f.customAttachment.key);
        if (uri) imgs.push(uri);
      }
      for (const b of f.breakdowns) {
        if (b.attachment?.key) {
          const uri = uriByKey.get(b.attachment.key);
          if (uri) imgs.push(uri);
        }
      }
      fabricPhotoMap.set(f.id, imgs);
    }

    const photoGridHtml = (imgs: string[]) =>
      imgs.length
        ? `<div class="photo-grid">${imgs
            .map(
              (src) =>
                `<div class="photo-item"><img src="${src}" alt="" /></div>`,
            )
            .join('')}</div>`
        : '';

    const allBatches = order.lines.flatMap((l) => l.workshopBatches);
    const totalOrdered = order.lines.reduce((s, l) => s + l.orderedQty, 0);
    const totalCut = order.lines.reduce(
      (s, l) => s + l.cuttingRecords.reduce((a, r) => a + r.quantity, 0),
      0,
    );
    const doneSteps = order.steps.filter(
      (s) => s.status === OrderStepStatus.DONE,
    ).length;

    const lineStats = order.lines.map((l) => {
      const cutQty = l.cuttingRecords.reduce((a, r) => a + r.quantity, 0);
      const workshopReceived = l.workshopBatches.reduce(
        (a, b) => a + b.receipts.reduce((x, r) => x + r.quantity, 0),
        0,
      );
      const ironedQty = l.ironingRecords.reduce((a, r) => a + r.quantity, 0);
      const fittedQty = l.accessoryFittingRecords.reduce(
        (a, r) => a + r.quantity,
        0,
      );
      const qcPassed = l.qualityChecks.reduce((a, q) => a + q.passedQty, 0);
      const qcRejected = l.qualityChecks.reduce((a, q) => a + q.rejectedQty, 0);
      const deliveredQty = l.deliveryItems.reduce((a, d) => a + d.quantity, 0);
      const returnedQty = l.returnItems.reduce((a, r) => a + r.quantity, 0);
      const openHoldQty = order.holds
        .filter((h) => h.orderLineId === l.id)
        .reduce((a, h) => a + h.quantity, 0);

      return {
        id: l.id,
        color: l.color,
        size: l.size,
        orderedQty: l.orderedQty,
        cutQty,
        remainingToCut: Math.max(0, l.orderedQty - cutQty),
        workshopReceived,
        ironedQty,
        fittedQty,
        qcPassed,
        qcRejected,
        deliveredQty,
        returnedQty,
        openHoldQty,
      };
    });

    const lineMap = new Map(lineStats.map((l) => [l.id, l]));

    const holdsHtml =
      order.holds.length > 0
        ? `<section class="section hold-section">
            <div class="section-head">
              <h2>القطع المرتجعة للتعديل والمعلقات المفتوحة (${order.holds.length})</h2>
            </div>
            <table>
              <thead>
                <tr>
                  <th>اللون والمقاس</th>
                  <th>الكمية</th>
                  <th>من مرحلة</th>
                  <th>إلى مرحلة</th>
                  <th>ملاحظة التعديل</th>
                </tr>
              </thead>
              <tbody>
                ${order.holds
                  .map(
                    (h) => `<tr>
                      <td>${esc(h.orderLine.color)} - ${esc(h.orderLine.size)}</td>
                      <td><b>${h.quantity}</b></td>
                      <td>${h.fromStage ? esc(STEP_LABELS[h.fromStage]) : '—'}</td>
                      <td>${esc(STEP_LABELS[h.stage])}</td>
                      <td>${esc(h.reason)}</td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </section>`
        : '';

    const stepsHtml = order.steps
      .map((step, idx) => {
        let body = '';
        if (step.status === OrderStepStatus.SKIPPED) {
          body = `<p class="empty">تم تحديد هذه المرحلة كغير مطلوبة (متجاوزة).</p>`;
        } else if (step.type === OrderStepType.PATTERN) {
          body = order.patterns.length
            ? order.patterns
                .map(
                  (p) => `<div class="subcard">
                    <div class="subcard-head"><strong>نسخة #${p.versionNum}</strong><span>${esc(p.designerName || '—')} · ${fmtDate(p.receivedAt, true)}</span></div>
                    ${p.note ? `<div class="note-line">ملاحظة: ${esc(p.note)}</div>` : ''}
                    ${photoGridHtml(patternPhotoMap.get(p.id) ?? [])}
                  </div>`,
                )
                .join('')
            : `<p class="empty">لا توجد نسخ باترون مسجلة.</p>`;
        } else if (step.type === OrderStepType.SAMPLE) {
          body = order.samples.length
            ? order.samples
                .map(
                  (s) => `<div class="subcard">
                    <div class="subcard-head"><strong>محاولة #${s.attemptNum} — ${esc(SAMPLE_STATUS_AR[s.status] ?? s.status)}</strong><span>${fmtDate(s.createdAt)}</span></div>
                    ${s.note ? `<div class="note-line">ملاحظة الفحص: ${esc(s.note)}</div>` : ''}
                    ${s.decisionNote ? `<div class="note-line">ملاحظة الزبون: ${esc(s.decisionNote)}</div>` : ''}
                    ${photoGridHtml(samplePhotoMap.get(s.id) ?? [])}
                  </div>`,
                )
                .join('')
            : `<p class="empty">لا توجد محاولات مساطر مسجلة.</p>`;
        } else if (step.type === OrderStepType.CLOTH) {
          body = fabrics.length
            ? fabrics
                .map(
                  (f) => `<div class="subcard">
                    <div class="subcard-head"><strong>${esc(f.material?.name ?? f.customName ?? 'قماش')}</strong><span>${fmtNum(f.quantity)} ${esc(f.unit)}</span></div>
                    ${f.note ? `<div class="note-line">ملاحظة: ${esc(f.note)}</div>` : ''}
                    ${photoGridHtml(fabricPhotoMap.get(f.id) ?? [])}
                    ${
                      f.breakdowns.length
                        ? `<table><thead><tr><th>اللون</th><th>المقاس</th><th>الكمية</th></tr></thead><tbody>${f.breakdowns
                            .map(
                              (b) =>
                                `<tr><td>${esc(b.color)}</td><td>${esc(b.size || '—')}</td><td>${fmtNum(b.quantity)}</td></tr>`,
                            )
                            .join('')}</tbody></table>`
                        : ''
                    }
                  </div>`,
                )
                .join('')
            : `<p class="empty">لم يتم إضافة أقمشة لهذا الطلب.</p>`;
        } else if (step.type === OrderStepType.ACCESSORIES) {
          body = accessories.length
            ? accessories
                .map(
                  (a) => `<div class="subcard">
                    <div class="subcard-head"><strong>${esc(a.material?.name ?? a.customName ?? 'إكسسوار')}</strong><span>${fmtNum(a.quantity)} ${esc(a.unit)}</span></div>
                    ${a.note ? `<div class="note-line">ملاحظة: ${esc(a.note)}</div>` : ''}
                    ${
                      a.breakdowns.length
                        ? `<table><thead><tr><th>اللون</th><th>مرتبط بقماش</th><th>الكمية</th></tr></thead><tbody>${a.breakdowns
                            .map(
                              (b) =>
                                `<tr><td>${esc(b.color)}</td><td>${esc(b.clothColor || 'غير مرتبط')}</td><td>${fmtNum(b.quantity)} ${esc(a.unit)}</td></tr>`,
                            )
                            .join('')}</tbody></table>`
                        : ''
                    }
                  </div>`,
                )
                .join('')
            : `<p class="empty">لم يتم إضافة إكسسوارات لهذا الطلب.</p>`;
        } else if (step.type === OrderStepType.CUTTING) {
          body = lineStats.length
            ? `<table><thead><tr><th>اللون</th><th>المقاس</th><th>المطلوب</th><th>تم قصه</th><th>المتبقي</th><th>معلق/تعديل</th></tr></thead><tbody>${lineStats
                .map(
                  (l) =>
                    `<tr><td>${esc(l.color)}</td><td>${esc(l.size)}</td><td>${l.orderedQty}</td><td>${l.cutQty}</td><td>${l.remainingToCut}</td><td>${l.openHoldQty}</td></tr>`,
                )
                .join('')}</tbody></table>`
            : `<p class="empty">لا توجد بنود إنتاج بعد.</p>`;
        } else if (step.type === OrderStepType.WORKSHOP) {
          body = allBatches.length
            ? `<table><thead><tr><th>المشغل</th><th>اللون والمقاس</th><th>مرسل</th><th>مستلم</th><th>أجر القطعة</th></tr></thead><tbody>${allBatches
                .map((b) => {
                  const rec = b.receipts.reduce((s, r) => s + r.quantity, 0);
                  return `<tr><td>${esc(b.workshop.name)}</td><td>${esc(b.orderLine.color)} - ${esc(b.orderLine.size)}</td><td>${b.sentQty}</td><td>${rec}</td><td>${b.ratePerPieceMinor} ل.س</td></tr>`;
                })
                .join('')}</tbody></table>`
            : `<p class="empty">لم يتم إرسال دفعات للمشغل بعد.</p>`;
        } else if (
          step.type === OrderStepType.IRONING ||
          step.type === OrderStepType.ACCESSORY_FITTING
        ) {
          const isIron = step.type === OrderStepType.IRONING;
          body = lineStats.length
            ? `<table><thead><tr><th>اللون</th><th>المقاس</th><th>المطلوب</th><th>مستلم من المشغل</th><th>${isIron ? 'مكوي' : 'تم التركيب'}</th></tr></thead><tbody>${lineStats
                .map(
                  (l) =>
                    `<tr><td>${esc(l.color)}</td><td>${esc(l.size)}</td><td>${l.orderedQty}</td><td>${l.workshopReceived}</td><td>${isIron ? l.ironedQty : l.fittedQty}</td></tr>`,
                )
                .join('')}</tbody></table>`
            : `<p class="empty">لا توجد بيانات قطع بعد.</p>`;
        } else if (step.type === OrderStepType.FINAL_CHECK) {
          body = lineStats.length
            ? `<table><thead><tr><th>اللون</th><th>المقاس</th><th>المطلوب</th><th>ناجح</th><th>مرفوض</th></tr></thead><tbody>${lineStats
                .map(
                  (l) =>
                    `<tr><td>${esc(l.color)}</td><td>${esc(l.size)}</td><td>${l.orderedQty}</td><td>${l.qcPassed}</td><td>${l.qcRejected}</td></tr>`,
                )
                .join('')}</tbody></table>`
            : `<p class="empty">لا توجد بيانات فحص بعد.</p>`;
        } else if (step.type === OrderStepType.DELIVERY) {
          const returnsTable =
            order.returns.length > 0
              ? `<div class="sub-heading">المرتجعات (${order.returns.length})</div><table><thead><tr><th>التاريخ</th><th>البنود</th><th>السبب</th></tr></thead><tbody>${order.returns
                  .map((r) => {
                    const itemsText = r.items
                      .map((it) => {
                        const ln = lineMap.get(it.orderLineId);
                        return `${ln ? `${esc(ln.color)} (${esc(ln.size)})` : 'بند'}: ${it.quantity} (${esc(DISPOSITION_AR[it.disposition])})`;
                      })
                      .join('، ');
                    return `<tr><td>${fmtDate(r.createdAt, true)}</td><td>${itemsText}</td><td>${esc(r.reason || '—')}</td></tr>`;
                  })
                  .join('')}</tbody></table>`
              : '';
          body = lineStats.length
            ? `<table><thead><tr><th>اللون</th><th>المقاس</th><th>المطلوب</th><th>مسلّم</th><th>مرتجع</th></tr></thead><tbody>${lineStats
                .map(
                  (l) =>
                    `<tr><td>${esc(l.color)}</td><td>${esc(l.size)}</td><td>${l.orderedQty}</td><td>${l.deliveredQty}</td><td>${l.returnedQty}</td></tr>`,
                )
                .join('')}</tbody></table>${returnsTable}`
            : `<p class="empty">لا توجد بيانات تسليم بعد.</p>`;
        }

        const stageHolds = order.holds.filter((h) => h.stage === step.type);
        const stageHoldsHtml = stageHolds.length
          ? `<div class="rework-box">${stageHolds
              .map(
                (h) =>
                  `<div>• <b>${esc(h.orderLine.color)} (${esc(h.orderLine.size)})</b> — ${h.quantity} قطعة: ${esc(h.reason)}</div>`,
              )
              .join('')}</div>`
          : '';

        return `<section class="section">
          <div class="section-head">
            <h2>${idx + 1}. ${esc(STEP_LABELS[step.type])}</h2>
            <span class="pill ${statusPillClass(step.status)}">${esc(STATUS_LABELS[step.status])}</span>
          </div>
          ${step.note?.trim() ? `<div class="step-note"><b>ملاحظة المرحلة:</b> ${esc(step.note.trim())}</div>` : ''}
          ${stageHoldsHtml}
          <div class="section-body">${body}</div>
        </section>`;
      })
      .join('');

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif; color: #0F1A2F; background: #FFF; font-size: 11px; line-height: 1.5; direction: rtl; }
    .header { border: 1px solid #CFDDF0; border-top: 4px solid #1D4ED8; border-radius: 10px; padding: 14px; background: #F8F9FD; margin-bottom: 12px; }
    .header-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
    .order-num { font-size: 17px; font-weight: 800; color: #1D4ED8; margin: 0; }
    .order-title { font-size: 13px; font-weight: 700; margin-top: 2px; }
    .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .info-box { background: #FFF; border: 1px solid #CFDDF0; border-radius: 8px; padding: 7px 10px; }
    .info-label { font-size: 9.5px; color: #6B7A8F; display: block; }
    .info-val { font-size: 12px; font-weight: 700; }
    .order-note { margin-top: 8px; padding: 7px 10px; background: #FFF; border-right: 3px solid #1D4ED8; border-radius: 6px; color: #4F6178; }
    .section { border: 1px solid #CFDDF0; border-radius: 10px; margin-bottom: 10px; overflow: hidden; page-break-inside: avoid; break-inside: avoid; }
    .hold-section { border-color: #C81E1E; }
    .hold-section .section-head { background: #F8E4E4; color: #9F1D25; }
    .section-head { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: #DBEAFF; border-bottom: 1px solid #CFDDF0; }
    .section-head h2 { margin: 0; font-size: 12.5px; font-weight: 700; }
    .section-body { padding: 10px 12px; }
    .pill { padding: 2px 9px; border-radius: 999px; font-size: 10px; font-weight: 700; }
    .pill-ok { background: #E2F3EB; color: #0F9D58; }
    .pill-wn { background: #FFF1E3; color: #b55b00; }
    .pill-bad { background: #F8E4E4; color: #9F1D25; }
    .pill-muted { background: #FFF; color: #6B7A8F; border: 1px solid #CFDDF0; }
    .step-note { margin: 8px 12px 0; padding: 6px 10px; background: #F8F9FD; border-radius: 6px; color: #4F6178; }
    .rework-box { margin: 8px 12px 0; padding: 8px 10px; background: #F8E4E4; border-radius: 6px; color: #9F1D25; }
    .subcard { border: 1px solid #E9EEF5; border-radius: 8px; padding: 8px; margin-bottom: 8px; page-break-inside: avoid; break-inside: avoid; }
    .subcard:last-child { margin-bottom: 0; }
    .subcard-head { display: flex; justify-content: space-between; margin-bottom: 4px; }
    .note-line { color: #6B7A8F; margin-bottom: 4px; }
    .sub-heading { font-weight: 700; color: #4F6178; margin: 10px 0 4px; }
    .photo-grid { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
    .photo-item { width: 96px; height: 80px; border: 1px solid #CFDDF0; border-radius: 6px; overflow: hidden; }
    .photo-item img { width: 100%; height: 100%; object-fit: cover; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 10.5px; }
    th, td { border: 1px solid #CFDDF0; padding: 5px 7px; text-align: right; }
    th { background: #F8F9FD; color: #4F6178; font-weight: 700; }
    .empty { margin: 0; color: #6B7A8F; }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-top">
      <div>
        <h1 class="order-num">تقرير الطلب ${esc(order.orderNumber)}</h1>
        <div class="order-title">${esc(order.title || 'بدون عنوان')}</div>
      </div>
      <div style="font-size:10px;color:#6B7A8F;">تاريخ التصدير: ${fmtDate(new Date(), true)}</div>
    </div>
    <div class="info-grid">
      <div class="info-box"><span class="info-label">الزبون</span><span class="info-val">${esc(order.customer.name)}</span></div>
      <div class="info-box"><span class="info-label">تاريخ الإنشاء</span><span class="info-val">${fmtDate(order.createdAt)}</span></div>
      <div class="info-box"><span class="info-label">الإنجاز</span><span class="info-val">${doneSteps}/${order.steps.length} مراحل · ${totalOrdered} قطعة (مقصوص: ${totalCut})</span></div>
    </div>
    ${order.note?.trim() ? `<div class="order-note"><b>ملاحظات الطلب:</b> ${esc(order.note.trim())}</div>` : ''}
  </header>
  ${holdsHtml}
  ${stepsHtml}
</body>
</html>`;

    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
      });

      // Derive a user-friendly file base name from the order title/note,
      // falling back to the order number if neither is set.
      const fileBaseName = this.toSafeFileName(
        order.title || order.note,
        order.orderNumber,
      );

      return {
        buffer: Buffer.from(pdfBytes),
        orderNumber: order.orderNumber,
        fileBaseName,
      };
    } finally {
      await browser.close();
    }
  }
}
