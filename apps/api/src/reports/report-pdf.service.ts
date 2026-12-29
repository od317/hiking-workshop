import { Injectable } from '@nestjs/common';
import { OrderStepType } from '@prisma/client';
import puppeteer from 'puppeteer';
import { ReportsService } from './reports.service';

export type ReportPdfWorkshopStage =
  'ALL' | 'SEWING' | 'BUTTONHOLES' | 'ACCESSORIES';
export type ReportPdfOrientation = 'portrait' | 'landscape';
export type ReportPdfDensity = 'normal' | 'compact';

export interface GenerateReportPdfInput {
  // Active report filters
  from: string;
  to: string;
  steps?: string;
  search?: string;

  // Document metadata
  title?: string;
  notes?: string;
  includeFiltersSummary?: boolean;
  includeKpis?: boolean;

  // Steps section
  includeSteps?: boolean;
  includeStepModels?: boolean;
  selectedStepKeys?: OrderStepType[];

  // Fabrics section
  includeFabrics?: boolean;
  includeFabricColors?: boolean;
  includeFabricModels?: boolean;
  selectedFabricKeys?: string[];

  // Workshops section
  includeWorkshops?: boolean;
  includeWorkshopModels?: boolean;
  includeWorkshopLines?: boolean;
  workshopStage?: ReportPdfWorkshopStage;
  selectedWorkshopIds?: string[];

  // Layout
  orientation?: ReportPdfOrientation;
  density?: ReportPdfDensity;
}

const WS_STAGE_LABELS: Record<ReportPdfWorkshopStage, string> = {
  ALL: 'كل الأقسام',
  SEWING: 'خياطة وتجميع',
  BUTTONHOLES: 'عراوي',
  ACCESSORIES: 'تجهيز إكسسوارات',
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

function fmtYmdDisplay(ymd?: string | null): string {
  if (!ymd) return '—';
  const parts = ymd.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return ymd;
}

@Injectable()
export class ReportPdfService {
  constructor(private readonly reportsService: ReportsService) {}

  private toSafeFileName(raw?: string | null, fallback = 'report'): string {
    const cleaned = (raw ?? '')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return (cleaned || fallback).slice(0, 80);
  }

  async generateReportPdf(
    input: GenerateReportPdfInput,
  ): Promise<{ buffer: Buffer; fileBaseName: string }> {
    const opts = {
      title: input.title?.trim() || 'تقرير الإنجاز',
      notes: input.notes?.trim() || '',
      includeFiltersSummary: input.includeFiltersSummary ?? true,
      includeKpis: input.includeKpis ?? true,

      includeSteps: input.includeSteps ?? true,
      includeStepModels: input.includeStepModels ?? true,
      selectedStepKeys: input.selectedStepKeys ?? [],

      includeFabrics: input.includeFabrics ?? false,
      includeFabricColors: input.includeFabricColors ?? true,
      includeFabricModels: input.includeFabricModels ?? false,
      selectedFabricKeys: input.selectedFabricKeys ?? [],

      includeWorkshops: input.includeWorkshops ?? false,
      includeWorkshopModels: input.includeWorkshopModels ?? true,
      includeWorkshopLines: input.includeWorkshopLines ?? false,
      workshopStage: (input.workshopStage ?? 'ALL') as ReportPdfWorkshopStage,
      selectedWorkshopIds: input.selectedWorkshopIds ?? [],

      orientation: (input.orientation ?? 'portrait') as ReportPdfOrientation,
      density: (input.density ?? 'normal') as ReportPdfDensity,
    };

    const query = {
      from: input.from,
      to: input.to,
      steps: input.steps || undefined,
      search: input.search?.trim() || undefined,
    };

    // Fetch only what the user actually selected
    const [overview, fabrics, workshops] = await Promise.all([
      opts.includeKpis || opts.includeSteps
        ? this.reportsService.getOverview(query)
        : Promise.resolve(null),
      opts.includeFabrics
        ? this.reportsService.getFabricsReport(query)
        : Promise.resolve(null),
      opts.includeWorkshops
        ? this.reportsService.getWorkshopsReport(query)
        : Promise.resolve(null),
    ]);

    const exportTimestamp = fmtDate(new Date(), true);
    const fromDisplay = fmtYmdDisplay(overview?.range?.from ?? input.from);
    const toDisplay = fmtYmdDisplay(overview?.range?.to ?? input.to);
    const isCompact = opts.density === 'compact';

    // ── Header Info Grid (matches OrderPdfService) ───────────
    const kpis = overview?.kpis;
    const headerBoxes: Array<{ label: string; value: string; cls?: string }> = [
      { label: 'العنوان', value: opts.title, cls: 'info-val-primary' },
      { label: 'من تاريخ', value: fromDisplay },
      { label: 'إلى تاريخ', value: toDisplay },
      { label: 'تاريخ التصدير', value: exportTimestamp },
    ];

    if (opts.includeKpis && kpis) {
      headerBoxes.push(
        { label: 'قطع مقصوصة', value: fmtNum(kpis.cutPieces) },
        {
          label: 'مستلم من المشاغل',
          value: fmtNum(kpis.workshopReceivedPieces),
        },
        {
          label: 'قطع مسلّمة',
          value: fmtNum(kpis.deliveredPieces),
          cls: 'info-val-ok',
        },
        { label: 'موديلات نشطة', value: fmtNum(kpis.activeModelsCount) },
      );
    }

    const filterChips: string[] = [];
    if (opts.includeFiltersSummary) {
      if (input.search?.trim()) {
        filterChips.push(`بحث: "${input.search.trim()}"`);
      }
      if (opts.includeWorkshops && opts.workshopStage !== 'ALL') {
        filterChips.push(`قسم المشاغل: ${WS_STAGE_LABELS[opts.workshopStage]}`);
      }
      if (opts.includeSteps && opts.selectedStepKeys.length > 0) {
        filterChips.push(`مراحل محددة: ${opts.selectedStepKeys.length}`);
      }
      if (opts.includeFabrics && opts.selectedFabricKeys.length > 0) {
        filterChips.push(`أقمشة محددة: ${opts.selectedFabricKeys.length}`);
      }
      if (opts.includeWorkshops && opts.selectedWorkshopIds.length > 0) {
        filterChips.push(`مشاغل محددة: ${opts.selectedWorkshopIds.length}`);
      }
    }

    const filtersBarHtml =
      filterChips.length > 0
        ? `<div class="filter-bar">${filterChips.map((c) => `<span class="filter-chip">${esc(c)}</span>`).join('')}</div>`
        : '';

    const notesHtml = opts.notes
      ? `<div class="order-note"><b>ملاحظات التقرير:</b> ${esc(opts.notes)}</div>`
      : '';

    // ── Section 1: Steps ─────────────────────────────────────
    let stepsHtml = '';
    if (opts.includeSteps && overview) {
      const activeSteps = (overview.steps ?? []).filter((s) => {
        const hasActivity =
          s.modelsCount > 0 ||
          s.primaryTotal > 0 ||
          s.secondaryTotal > 0 ||
          s.stepsCompletedCount > 0;
        if (!hasActivity) return false;
        if (opts.selectedStepKeys.length > 0) {
          return opts.selectedStepKeys.includes(s.step);
        }
        return true;
      });

      if (activeSteps.length === 0) {
        stepsHtml = `<section class="section">
          <div class="section-head"><h2>1. تقرير المراحل</h2><span class="pill pill-muted">0</span></div>
          <div class="section-body"><p class="empty">لا يوجد عمل مسجّل للمراحل المحددة في هذه الفترة.</p></div>
        </section>`;
      } else {
        const summaryRows = activeSteps
          .map(
            (s, i) => `<tr${i % 2 === 1 ? ' class="color-group-alt"' : ''}>
              <td><b>${esc(s.label)}</b></td>
              <td class="num num-primary"><b>${fmtNum(s.primaryTotal)}</b> ${esc(s.unitLabel)}</td>
              <td class="num">${s.secondaryLabel ? `${fmtNum(s.secondaryTotal)} <span class="cell-sub">(${esc(s.secondaryLabel)})</span>` : '—'}</td> <td class="num">${s.tertiaryLabel && s.tertiaryTotal > 0 ? `${fmtNum(s.tertiaryTotal)} <span class="cell-sub">(${esc(s.tertiaryLabel)})</span>` : '—'}</td>
              <td class="num">${fmtNum(s.modelsCount)}</td>
              <td class="num num-ok">${fmtNum(s.stepsCompletedCount)}</td>
            </tr>`,
          )
          .join('');

        const stepModelCards = opts.includeStepModels
          ? activeSteps
              .filter((s) => s.models.length > 0)
              .map(
                (s) => `<div class="subcard">
                  <div class="subcard-head">
                    <strong>${esc(s.label)} (${s.models.length} موديل)</strong>
                    <span class="pill pill-primary">${fmtNum(s.primaryTotal)} ${esc(s.unitLabel)}</span>
                  </div>
                  <table class="grouped-table compact-table">
                    <thead>
                      <tr>
                        <th>الموديل</th>
                        <th>الزبون / الملخص</th>
                        <th class="num">الكمية</th>
                        <th class="num">الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${s.models
                        .map(
                          (
                            m,
                            idx,
                          ) => `<tr${idx % 2 === 1 ? ' class="color-group-alt"' : ''}>
                            <td><b>${esc(m.orderNumber)}</b>${m.title ? ` · ${esc(m.title)}` : ''}</td>
                            <td>${esc(m.customerName)}${m.summary ? ` <span class="cell-sub">· ${esc(m.summary)}</span>` : ''}</td>
                            <td class="num num-primary"><b>${fmtNum(m.primaryQty)}</b>${esc(s.unitLabel)}</td>
                            <td class="num">${m.stepDoneInRange ? '<span class="pill pill-ok">مكتملة</span>' : '<span class="pill pill-muted">قيد العمل</span>'}</td>
                          </tr>`,
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`,
              )
              .join('')
          : '';

        stepsHtml = `<section class="section">
          <div class="section-head">
            <h2>تقرير المراحل</h2>
            <span class="pill pill-primary">${activeSteps.length} مرحلة</span>
          </div>
          <div class="section-body">
            <table class="grouped-table compact-table">
              <thead>
                <tr>
                  <th>المرحلة</th>
                  <th class="num">الإجمالي</th>
                  <th class="num">إحصائية ثانية</th>
                  <th class="num">إحصائية ثالثة</th>
                  <th class="num">الموديلات</th>
                  <th class="num">مكتملة</th>
                </tr>
              </thead>
              <tbody>${summaryRows}</tbody>
            </table>
            ${stepModelCards}
          </div>
        </section>`;
      }
    }

    // ── Section 2: Fabrics ───────────────────────────────────
    let fabricsHtml = '';
    if (opts.includeFabrics && fabrics) {
      const list = (fabrics.fabrics ?? []).filter((f) =>
        opts.selectedFabricKeys.length > 0
          ? opts.selectedFabricKeys.includes(f.fabricKey)
          : true,
      );

      if (list.length === 0) {
        fabricsHtml = `<section class="section">
          <div class="section-head"><h2>تقرير الأقمشة</h2><span class="pill pill-muted">0</span></div>
          <div class="section-body"><p class="empty">لا يوجد نشاط للأقمشة المحددة في هذه الفترة.</p></div>
        </section>`;
      } else {
        const totals = list.reduce(
          (acc, f) => ({
            cut: acc.cut + Number(f.cutQty || 0),
            ws: acc.ws + Number(f.workshopReceivedQty || 0),
            ironPack:
              acc.ironPack +
              Number(f.ironedQty || 0) +
              Number(f.packagedQty || 0),
            qc: acc.qc + Number(f.qcPassedQty || 0),
            del: acc.del + Number(f.deliveredQty || 0),
          }),
          { cut: 0, ws: 0, ironPack: 0, qc: 0, del: 0 },
        );

        const summaryRows = list
          .map(
            (f, i) => `<tr${i % 2 === 1 ? ' class="color-group-alt"' : ''}>
              <td><b>${esc(f.name)}</b>${f.supplier ? ` <span class="cell-sub">· ${esc(f.supplier)}</span>` : ''}</td>
              <td class="num">${fmtNum(f.consumedQty)} ${esc(f.unit)}</td>
              <td class="num"><b>${fmtNum(f.cutQty)}</b></td>
              <td class="num">${fmtNum(f.workshopReceivedQty)}</td>
              <td class="num">${fmtNum(Number(f.ironedQty || 0) + Number(f.packagedQty || 0))}</td>
              <td class="num">${fmtNum(f.qcPassedQty)}</td>
              <td class="num num-ok">${fmtNum(f.deliveredQty)}</td>
              <td class="num">${fmtNum(f.modelsCount)}</td>
            </tr>`,
          )
          .join('');

        const detailCards =
          opts.includeFabricColors || opts.includeFabricModels
            ? list
                .map((f) => {
                  const colorsHtml =
                    opts.includeFabricColors && f.colors.length > 0
                      ? `<div class="sub-heading">حسب اللون (${f.colors.length})</div>
                        <table class="grouped-table compact-table">
                          <thead>
                            <tr>
                              <th>اللون</th>
                              <th class="num">مستهلك</th>
                              <th class="num">مقصوص</th>
                              <th class="num">مشغل</th>
                              <th class="num">مسلّم</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${f.colors
                              .map(
                                (
                                  c,
                                  idx,
                                ) => `<tr${idx % 2 === 1 ? ' class="color-group-alt"' : ''}>
                                  <td><b>${esc(c.color)}</b></td>
                                  <td class="num">${c.consumedQty > 0 ? `${fmtNum(c.consumedQty)} ${esc(f.unit)}` : '—'}</td>
                                  <td class="num">${fmtNum(c.cutQty)}</td>
                                  <td class="num">${fmtNum(c.workshopReceivedQty)}</td>
                                  <td class="num num-ok">${fmtNum(c.deliveredQty)}</td>
                                </tr>`,
                              )
                              .join('')}
                          </tbody>
                        </table>`
                      : '';

                  const modelsHtml =
                    opts.includeFabricModels && f.models?.length > 0
                      ? `<div class="sub-heading">حسب الموديل (${f.models.length})</div>
                        <table class="grouped-table compact-table">
                          <thead>
                            <tr>
                              <th>الموديل</th>
                              <th>الزبون والألوان</th>
                              <th class="num">مستهلك</th>
                              <th class="num">مقصوص</th>
                              <th class="num">مشغل</th>
                              <th class="num">مسلّم</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${f.models
                              .map(
                                (
                                  m,
                                  idx,
                                ) => `<tr${idx % 2 === 1 ? ' class="color-group-alt"' : ''}>
                                  <td><b>${esc(m.orderNumber)}</b>${m.title ? ` · ${esc(m.title)}` : ''}</td>
                                  <td>${esc(m.customerName)}${m.colors?.length ? ` <span class="cell-sub">· ${esc(m.colors.join('، '))}</span>` : ''}</td>
                                  <td class="num">${m.consumedQty > 0 ? `${fmtNum(m.consumedQty)} ${esc(f.unit)}` : '—'}</td>
                                  <td class="num">${fmtNum(m.cutQty)}</td>
                                  <td class="num">${fmtNum(m.workshopReceivedQty)}</td>
                                  <td class="num num-ok">${fmtNum(m.deliveredQty)}</td>
                                </tr>`,
                              )
                              .join('')}
                          </tbody>
                        </table>`
                      : '';

                  if (!colorsHtml && !modelsHtml) return '';
                  return `<div class="subcard">
                    <div class="subcard-head">
                      <strong>${esc(f.name)}${f.supplier ? ` <span class="cell-sub">· ${esc(f.supplier)}</span>` : ''}</strong> <span class="pill pill-primary">${f.consumedQty > 0 ? `${fmtNum(f.consumedQty)} ${esc(f.unit)}` : `${fmtNum(f.cutQty)} قطعة`}</span>
                    </div>
                    ${colorsHtml}
                    ${modelsHtml}
                  </div>`;
                })
                .join('')
            : '';

        fabricsHtml = `<section class="section">
          <div class="section-head">
            <h2>تقرير الأقمشة</h2>
            <span class="pill pill-primary">${list.length} صنف</span>
          </div>
          <div class="section-body">
            <table class="grouped-table compact-table">
              <thead>
                <tr>
                  <th>القماش</th>
                  <th class="num">مستهلك</th>
                  <th class="num">مقصوص</th>
                  <th class="num">مشغل</th>
                  <th class="num">كوي وامبلاج</th>
                  <th class="num">فحص</th>
                  <th class="num">مسلّم</th>
                  <th class="num">موديلات</th>
                </tr>
              </thead>
              <tbody>${summaryRows}</tbody>
              <tfoot>
                <tr>
                  <td>الإجمالي</td>
                  <td class="num">—</td>
                  <td class="num">${fmtNum(totals.cut)}</td>
                  <td class="num">${fmtNum(totals.ws)}</td>
                  <td class="num">${fmtNum(totals.ironPack)}</td>
                  <td class="num">${fmtNum(totals.qc)}</td>
                  <td class="num">${fmtNum(totals.del)}</td>
                  <td class="num">—</td>
                </tr>
              </tfoot>
            </table>
            ${detailCards}
          </div>
        </section>`;
      }
    }

    // ── Section 3: Workshops ─────────────────────────────────
    let workshopsHtml = '';
    if (opts.includeWorkshops && workshops) {
      const list = (workshops.workshops ?? []).filter((w) => {
        if (
          opts.selectedWorkshopIds.length > 0 &&
          !opts.selectedWorkshopIds.includes(w.workshopId)
        ) {
          return false;
        }
        if (opts.workshopStage === 'SEWING') {
          return w.sewingSent > 0 || w.sewingReceived > 0;
        }
        if (opts.workshopStage === 'BUTTONHOLES') {
          return w.buttonholesSent > 0 || w.buttonholesReceived > 0;
        }
        if (opts.workshopStage === 'ACCESSORIES') {
          return (
            w.accessorySent > 0 ||
            w.accessoryReady > 0 ||
            w.accessoryNeedsFix > 0
          );
        }
        return true;
      });

      if (list.length === 0) {
        workshopsHtml = `<section class="section">
          <div class="section-head"><h2>تقرير المشاغل</h2><span class="pill pill-muted">0</span></div>
          <div class="section-body"><p class="empty">لا يوجد نشاط للمشاغل المحددة في هذه الفترة.</p></div>
        </section>`;
      } else {
        const totals = list.reduce(
          (acc, w) => ({
            sewRec: acc.sewRec + Number(w.sewingReceived || 0),
            sewSent: acc.sewSent + Number(w.sewingSent || 0),
            bhRec: acc.bhRec + Number(w.buttonholesReceived || 0),
            bhSent: acc.bhSent + Number(w.buttonholesSent || 0),
            accReady: acc.accReady + Number(w.accessoryReady || 0),
            accSent: acc.accSent + Number(w.accessorySent || 0),
            grandRec:
              acc.grandRec +
              Number(w.totalGarmentReceived || 0) +
              Number(w.accessoryReady || 0),
          }),
          {
            sewRec: 0,
            sewSent: 0,
            bhRec: 0,
            bhSent: 0,
            accReady: 0,
            accSent: 0,
            grandRec: 0,
          },
        );

        const summaryRows = list
          .map(
            (w, i) => `<tr${i % 2 === 1 ? ' class="color-group-alt"' : ''}>
              <td><b>${esc(w.name)}</b></td>
              <td class="num"><span class="num-ok">${fmtNum(w.sewingReceived)}</span> <span class="cell-sub">/ ${fmtNum(w.sewingSent)}</span></td>
              <td class="num"><span class="num-ok">${fmtNum(w.buttonholesReceived)}</span> <span class="cell-sub">/ ${fmtNum(w.buttonholesSent)}</span></td>
              <td class="num"><span class="num-ok">${fmtNum(w.accessoryReady)}</span> <span class="cell-sub">/ ${fmtNum(w.accessorySent)}</span></td>
              <td class="num num-ok"><b>${fmtNum(Number(w.totalGarmentReceived || 0) + Number(w.accessoryReady || 0))}</b></td>
              <td class="num">${fmtNum(w.modelsCount)}</td>
            </tr>`,
          )
          .join('');

        const detailCards = opts.includeWorkshopModels
          ? list
              .filter((w) => w.models.length > 0)
              .map((w) => {
                const bodyHtml = opts.includeWorkshopLines
                  ? w.models
                      .map(
                        (m) => `<div class="nested-model">
                          <div class="sub-heading">
                            <span><b>${esc(m.orderNumber)}</b>${m.title ? ` · ${esc(m.title)}` : ''} <span class="cell-sub">· ${esc(m.customerName)}</span></span>
                            <span class="num-ok">مستلم ${fmtNum(m.sewingReceived + m.buttonholesReceived + m.accessoryReady)}</span>
                          </div>
                          ${
                            m.lines?.length > 0
                              ? `<table class="grouped-table compact-table">
                                  <thead>
                                    <tr>
                                      <th>القسم</th>
                                      <th>البند</th>
                                      <th class="num">مرسل</th>
                                      <th class="num">مستلم</th>
                                      <th class="num">تعديل</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    ${m.lines
                                      .map(
                                        (
                                          ln,
                                          idx,
                                        ) => `<tr${idx % 2 === 1 ? ' class="color-group-alt"' : ''}>
                                          <td><b>${esc(ln.stageLabel)}</b></td>
                                          <td>${esc(ln.itemLabel)}</td>
                                          <td class="num">${fmtNum(ln.sentQty)}</td>
                                          <td class="num num-ok">${fmtNum(ln.receivedQty)} ${esc(ln.unit)}</td>
                                          <td class="num ${ln.needsFixQty > 0 ? 'num-bad' : ''}">${ln.needsFixQty > 0 ? fmtNum(ln.needsFixQty) : '—'}</td>
                                        </tr>`,
                                      )
                                      .join('')}
                                  </tbody>
                                </table>`
                              : ''
                          }
                        </div>`,
                      )
                      .join('')
                  : `<table class="grouped-table compact-table">
                      <thead>
                        <tr>
                          <th>الموديل</th>
                          <th>الزبون</th>
                          <th class="num">خياطة (م/مر)</th>
                          <th class="num">عراوي (م/مر)</th>
                          <th class="num">إكسسوار (ج/مر)</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${w.models
                          .map(
                            (
                              m,
                              idx,
                            ) => `<tr${idx % 2 === 1 ? ' class="color-group-alt"' : ''}>
                              <td><b>${esc(m.orderNumber)}</b>${m.title ? ` · ${esc(m.title)}` : ''}</td>
                              <td>${esc(m.customerName)}</td>
                              <td class="num">${m.sewingSent > 0 || m.sewingReceived > 0 ? `${fmtNum(m.sewingReceived)} / ${fmtNum(m.sewingSent)}` : '—'}</td>
                              <td class="num">${m.buttonholesSent > 0 || m.buttonholesReceived > 0 ? `${fmtNum(m.buttonholesReceived)} / ${fmtNum(m.buttonholesSent)}` : '—'}</td>
                              <td class="num">${m.accessorySent > 0 || m.accessoryReady > 0 ? `${fmtNum(m.accessoryReady)} / ${fmtNum(m.accessorySent)}` : '—'}</td>
                            </tr>`,
                          )
                          .join('')}
                      </tbody>
                    </table>`;

                return `<div class="subcard">
                  <div class="subcard-head">
                    <strong>${esc(w.name)} (${w.modelsCount} موديل)</strong>
                    <span class="pill pill-primary">مستلم ${fmtNum(Number(w.totalGarmentReceived || 0) + Number(w.accessoryReady || 0))}</span>
                  </div>
                  ${bodyHtml}
                </div>`;
              })
              .join('')
          : '';

        workshopsHtml = `<section class="section">
          <div class="section-head">
            <h2>تقرير المشاغل${opts.workshopStage !== 'ALL' ? ` · ${WS_STAGE_LABELS[opts.workshopStage]}` : ''}</h2>
            <span class="pill pill-primary">${list.length} مشغل</span>
          </div>
          <div class="section-body">
            <table class="grouped-table compact-table">
              <thead>
                <tr>
                  <th>المشغل</th>
                  <th class="num">خياطة (مستلم/مرسل)</th>
                  <th class="num">عراوي (مستلم/مرسل)</th>
                  <th class="num">إكسسوار (جاهز/مرسل)</th>
                  <th class="num">إجمالي المستلم</th>
                  <th class="num">موديلات</th>
                </tr>
              </thead>
              <tbody>${summaryRows}</tbody>
              <tfoot>
                <tr>
                  <td>الإجمالي</td>
                  <td class="num">${fmtNum(totals.sewRec)} / ${fmtNum(totals.sewSent)}</td>
                  <td class="num">${fmtNum(totals.bhRec)} / ${fmtNum(totals.bhSent)}</td>
                  <td class="num">${fmtNum(totals.accReady)} / ${fmtNum(totals.accSent)}</td>
                  <td class="num">${fmtNum(totals.grandRec)}</td>
                  <td class="num">—</td>
                </tr>
              </tfoot>
            </table>
            ${detailCards}
          </div>
        </section>`;
      }
    }

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4 ${opts.orientation}; margin: 6mm 6mm 9mm 6mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #1E293B;
      background: #FFF;
      font-size: ${isCompact ? '9.5px' : '11px'};
      line-height: ${isCompact ? '1.25' : '1.4'};
      direction: rtl;
    }
    .header {
      border: 1px solid #CFDDF0;
      border-top: 3px solid #1D4ED8;
      border-radius: 5px;
      padding: 6px 8px;
      background: #F8FAFD;
      margin-bottom: 8px;
      break-inside: avoid;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 5px;
    }
    .info-box {
      background: #FFF;
      border: 1px solid #DCE6F3;
      border-radius: 4px;
      padding: 4px 7px;
      min-width: 0;
    }
    .info-label {
      font-size: 8.5px;
      color: #64748B;
      display: block;
    }
    .info-val {
      font-size: 12px;
      font-weight: 700;
      color: #1E293B;
      display: block;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .info-val-primary { color: #1D4ED8; font-weight: 800; }
    .info-val-ok { color: #0F9D58; font-weight: 800; }
    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 5px;
    }
    .filter-chip {
      background: #EEF4FF;
      border: 1px solid #C7D8FA;
      color: #1D4ED8;
      border-radius: 999px;
      padding: 1px 7px;
      font-size: 9px;
      font-weight: 700;
    }
    .order-note {
      margin-top: 5px;
      padding: 4px 8px;
      background: #FFF;
      border-right: 3px solid #1D4ED8;
      border-radius: 3px;
      color: #475569;
      font-size: 10px;
    }
    .section {
      border: 1px solid #D5E1F0;
      border-radius: 5px;
      background: #FFF;
      margin-bottom: 9px;
      break-inside: auto;
    }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 5px 8px;
      background: #EAF2FE;
      border-bottom: 1px solid #C7D9F2;
      border-right: 3px solid #1D4ED8;
      border-radius: 4px 4px 0 0;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-head h2 {
      margin: 0;
      font-size: ${isCompact ? '11px' : '12.5px'};
      font-weight: 800;
      color: #1E293B;
    }
    .section-body {
      padding: ${isCompact ? '5px' : '7px'};
      display: flex;
      flex-direction: column;
      gap: ${isCompact ? '5px' : '7px'};
    }
    .subcard {
      border: 1px solid #DCE6F3;
      border-radius: 4px;
      padding: ${isCompact ? '4px 6px' : '6px 8px'};
      background: #FFF;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .subcard-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
      font-size: ${isCompact ? '10px' : '11px'};
      break-after: avoid;
    }
    .sub-heading {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-weight: 700;
      font-size: ${isCompact ? '9.5px' : '10.5px'};
      color: #334155;
      margin: 5px 0 3px;
      break-after: avoid;
    }
    .nested-model {
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px dashed #D5E1F0;
    }
    .nested-model:first-child {
      margin-top: 0;
      padding-top: 0;
      border-top: none;
    }
    .pill {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 700;
      white-space: nowrap;
    }
    .pill-primary { background: #DBEAFE; color: #1D4ED8; }
    .pill-ok { background: #E2F3EB; color: #0F9D58; }
    .pill-muted { background: #FFF; color: #64748B; border: 1px solid #CFDDF0; }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: ${isCompact ? '9px' : '10px'};
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td {
      border: 1px solid #D5E1F0;
      padding: ${isCompact ? '2.5px 5px' : '4px 6px'};
      text-align: right;
      vertical-align: middle;
    }
    th {
      background: #F4F7FC;
      color: #334155;
      font-weight: 700;
      font-size: ${isCompact ? '8.5px' : '9.5px'};
    }
    table.grouped-table tbody tr { background: #FFF; }
    table.grouped-table tbody tr.color-group-alt { background: #F4F8FF; }
    tfoot td {
      background: #F1F5FC;
      font-weight: 700;
      color: #1E293B;
      border-top: 1.5px solid #B7CBE8;
    }
    .num {
      text-align: center;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .num-primary { color: #1D4ED8; }
    .num-ok { color: #0F9D58; font-weight: 700; }
    .num-bad { color: #C81E1E; font-weight: 700; }
    .cell-sub { font-size: 8.5px; color: #64748B; font-weight: 400; }
    .empty { margin: 0; color: #64748B; text-align: center; padding: 6px; }
  </style>
</head>
<body>
  <header class="header">
    <div class="info-grid">
      ${headerBoxes
        .map(
          (b) => `<div class="info-box">
            <span class="info-label">${esc(b.label)}</span>
            <span class="info-val ${b.cls ?? ''}">${esc(b.value)}</span>
          </div>`,
        )
        .join('')}
    </div>
    ${filtersBarHtml}
    ${notesHtml}
  </header>

  ${stepsHtml}
  ${fabricsHtml}
  ${workshopsHtml}
</body>
</html>`;

    const browser = await puppeteer.launch({
      headless: true,
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    try {
      const page = await browser.newPage();
      await page.setViewport(
        opts.orientation === 'landscape'
          ? { width: 1104, height: 782 }
          : { width: 782, height: 1104 },
      );
      await page.emulateMediaType('print');
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(async () => {
        if (document.fonts?.ready) await document.fonts.ready;
      });

      const pdfBytes = await page.pdf({
        format: 'A4',
        landscape: opts.orientation === 'landscape',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: `
          <div style="width:100%;padding:0 6mm;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-size:7.5px;color:#64748B;display:flex;justify-content:space-between;align-items:center;" dir="rtl">
            <span>TAMAM | تمام · ${esc(opts.title)} (${esc(fromDisplay)} ← ${esc(toDisplay)})</span>
            <span>تصدير: ${esc(exportTimestamp)}</span>
            <span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span>
          </div>`,
        margin: { top: '6mm', bottom: '9mm', left: '6mm', right: '6mm' },
      });

      const fileBaseName = this.toSafeFileName(
        `${opts.title}-${input.from}_${input.to}`,
        `report-${input.from}_${input.to}`,
      );

      return { buffer: Buffer.from(pdfBytes), fileBaseName };
    } finally {
      await browser.close();
    }
  }
}
