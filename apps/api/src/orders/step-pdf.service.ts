import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AccessoryPrepSourcePool,
  HoldStatus,
  MaterialKind,
  OrderStepStatus,
  OrderStepType,
  ReturnDisposition,
  SampleStatus,
  WorkshopSection,
} from '@prisma/client';
import puppeteer from 'puppeteer';
import { PrismaService } from '../prisma/prisma.service';
import { ExportStepPdfDto } from './dto/export-step-pdf.dto';

const STEP_LABELS: Record<OrderStepType, string> = {
  PATTERN: 'الباترون',
  SAMPLE: 'المسطرة',
  ACCESSORIES: 'الإكسسوارات',
  CLOTH: 'القماش',
  CUTTING: 'القص',
  WORKSHOP: 'الخياطة والتجميع',
  IRONING: 'كوي و امبلاج',
  ACCESSORY_FITTING: 'تركيب الإكسسوارات',
  FINAL_CHECK: 'الفحص النهائي',
  DELIVERY: 'التسليم والمرتجع',
};

const STEP_STATUS_AR: Record<OrderStepStatus, string> = {
  NOT_STARTED: 'لم تبدأ',
  IN_PROGRESS: 'قيد العمل',
  DONE: 'مكتملة',
  BLOCKED: 'متوقفة',
  SKIPPED: 'متجاوزة',
};

const SAMPLE_STATUS_AR: Record<SampleStatus, string> = {
  PENDING: 'قيد الانتظار',
  APPROVED: 'مقبولة',
  REJECTED: 'مرفوضة',
};

const DISPOSITION_AR: Record<ReturnDisposition, string> = {
  RESTOCK: 'مخزون',
  REPAIR: 'إصلاح',
  WRITE_OFF: 'تالف',
};

const SIZE_ORDER = [
  'XXS',
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '2XL',
  'XXXL',
  '3XL',
  '4XL',
  '5XL',
];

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

const pad = (n: number) => String(n).padStart(2, '0');
const round3 = (n: number) => Math.round(n * 1000) / 1000;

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

function fmtOptNum(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(v).trim() || null;
}

function fmtDate(iso?: Date | string | null, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return withTime
    ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    : date;
}

function isMeterUnit(unit?: string | null): boolean {
  const u = (unit ?? '').trim().toLowerCase();
  return (
    u === 'متر' || u === 'م' || u === 'm' || u === 'meter' || u === 'meters'
  );
}

function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort((a, b) => {
    const ua = a.trim().toUpperCase();
    const ub = b.trim().toUpperCase();
    const ia = SIZE_ORDER.indexOf(ua);
    const ib = SIZE_ORDER.indexOf(ub);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    const na = Number(ua);
    const nb = Number(ub);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return ua.localeCompare(ub);
  });
}

function makeNormalizedSet(values?: string[]): Set<string> | null {
  if (!values || values.length === 0) return null;
  return new Set(values.map((v) => v.trim().toLowerCase()));
}

function makeExactSet(values?: string[]): Set<string> | null {
  if (!values || values.length === 0) return null;
  return new Set(values.map((v) => v.trim()));
}

function renderMatrixTable<
  T extends { color: string; size: string; orderedQty: number },
>(
  rows: T[],
  pick: (row: T) => { done: number; bad?: number; badTag?: string },
  extraCol?: {
    header: string;
    cellForGroup: (group: T[]) => string;
    footer?: string;
  },
): string {
  if (rows.length === 0) {
    return '<div class="empty-box">لا توجد بيانات مطابقة للفلاتر المحددة</div>';
  }

  const byColor = new Map<string, T[]>();
  const sizeSet = new Set<string>();
  for (const r of rows) {
    const k = r.color.trim().toLowerCase();
    const list = byColor.get(k) ?? [];
    list.push(r);
    byColor.set(k, list);
    sizeSet.add((r.size ?? '').trim() || '—');
  }

  const sizes = sortSizes([...sizeSet]);
  const colDone = new Map<string, number>();
  const colOrd = new Map<string, number>();
  for (const sz of sizes) {
    colDone.set(sz, 0);
    colOrd.set(sz, 0);
  }

  let grandDone = 0;
  let grandOrd = 0;

  const bodyRows = [...byColor.values()]
    .map((group, idx) => {
      const alt = idx % 2 === 1 ? ' class="alt-row"' : '';
      const colorLabel = group[0].color;
      const bySize = new Map<
        string,
        { done: number; ord: number; bad: number; badTag: string }
      >();

      let rowDone = 0;
      let rowOrd = 0;
      let rowBad = 0;
      let rowBadTag = '';

      for (const r of group) {
        const sz = (r.size ?? '').trim() || '—';
        const val = pick(r);
        const cur = bySize.get(sz) ?? {
          done: 0,
          ord: 0,
          bad: 0,
          badTag: val.badTag ?? '-',
        };
        cur.done += val.done;
        cur.ord += r.orderedQty;
        cur.bad += val.bad ?? 0;
        if (val.badTag) cur.badTag = val.badTag;
        bySize.set(sz, cur);

        rowDone += val.done;
        rowOrd += r.orderedQty;
        rowBad += val.bad ?? 0;
        if (val.badTag) rowBadTag = val.badTag;

        colDone.set(sz, (colDone.get(sz) ?? 0) + val.done);
        colOrd.set(sz, (colOrd.get(sz) ?? 0) + r.orderedQty);
      }

      grandDone += rowDone;
      grandOrd += rowOrd;

      const cells = sizes
        .map((sz) => {
          const c = bySize.get(sz);
          if (!c || c.ord === 0) return '<td class="num zero">·</td>';
          const badHtml =
            c.bad > 0
              ? ` <span class="num-bad">${esc(c.badTag)}${c.bad}</span>`
              : '';
          if (c.done >= c.ord) {
            return `<td class="num"><span class="num-ok">${c.done}</span>${badHtml}</td>`;
          }
          if (c.done > 0) {
            return `<td class="num"><span class="num-wn">${c.done}</span><span class="sub">/${c.ord}</span>${badHtml}</td>`;
          }
          return `<td class="num"><span class="zero">0/${c.ord}</span>${badHtml}</td>`;
        })
        .join('');

      const totalCls =
        rowDone >= rowOrd && rowOrd > 0
          ? 'num-ok'
          : rowDone > 0
            ? 'num-wn'
            : 'zero';
      const totalTxt =
        rowDone >= rowOrd && rowOrd > 0
          ? `${rowDone}`
          : `${rowDone}<span class="sub">/${rowOrd}</span>`;
      const rowBadHtml =
        rowBad > 0
          ? ` <span class="num-bad">${esc(rowBadTag)}${rowBad}</span>`
          : '';

      return `<tr${alt}>
        <td><b>${esc(colorLabel)}</b></td>
        ${cells}
        <td class="num"><span class="${totalCls}">${totalTxt}</span>${rowBadHtml}</td>
        ${extraCol ? `<td class="num">${esc(extraCol.cellForGroup(group))}</td>` : ''}
      </tr>`;
    })
    .join('');

  const footCells = sizes
    .map((sz) => {
      const d = colDone.get(sz) ?? 0;
      const o = colOrd.get(sz) ?? 0;
      if (o === 0) return '<td class="num">·</td>';
      return `<td class="num">${d >= o ? d : `${d}/${o}`}</td>`;
    })
    .join('');

  return `<table>
    <thead>
      <tr>
        <th>اللون</th>
        ${sizes.map((sz) => `<th class="num">${esc(sz)}</th>`).join('')}
        <th class="num">المجموع</th>
        ${extraCol ? `<th class="num">${esc(extraCol.header)}</th>` : ''}
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
    <tfoot>
      <tr>
        <td>الإجمالي</td>
        ${footCells}
        <td class="num">${grandDone >= grandOrd ? grandDone : `${grandDone}/${grandOrd}`}</td>
        ${extraCol ? `<td class="num">${esc(extraCol.footer ?? '—')}</td>` : ''}
      </tr>
    </tfoot>
  </table>`;
}

@Injectable()
export class StepPdfService {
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

  private toSafeFileName(raw: string): string {
    return (
      raw
        .trim()
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80) || 'step-report'
    );
  }

  // ────────────────────────────────────────────────────────────────────────
  // 1. AVAILABLE FILTER OPTIONS FOR THIS ORDER & STEP
  // ────────────────────────────────────────────────────────────────────────
  async getStepPdfOptions(
    orderId: string,
    stepType: OrderStepType,
  ): Promise<StepPdfOptionsResponse> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      select: {
        id: true,
        orderNumber: true,
        steps: {
          where: { type: stepType },
          select: { note: true },
        },
        holds: {
          where: { status: HoldStatus.OPEN, stage: stepType },
          select: { id: true },
        },
        lines: {
          select: { color: true, size: true },
          orderBy: [{ color: 'asc' }, { size: 'asc' }],
        },
      },
    });

    if (!order) {
      throw new NotFoundException('الطلب غير موجود');
    }

    const [patternRows, sampleRows, workshopBatchRows, materialRows] =
      await Promise.all([
        stepType === OrderStepType.PATTERN
          ? this.prisma.pattern.findMany({
              where: { orderId, deletedAt: null },
              orderBy: { versionNum: 'desc' },
              select: { id: true, versionNum: true, designerName: true },
            })
          : Promise.resolve([]),
        stepType === OrderStepType.SAMPLE
          ? this.prisma.sample.findMany({
              where: { orderId, deletedAt: null },
              orderBy: { attemptNum: 'desc' },
              select: { id: true, attemptNum: true, status: true },
            })
          : Promise.resolve([]),
        stepType === OrderStepType.WORKSHOP
          ? this.prisma.workshopBatch.findMany({
              where: { orderId },
              select: {
                section: true,
                workshop: { select: { id: true, name: true } },
                orderLine: { select: { color: true, size: true } },
              },
            })
          : Promise.resolve([]),
        stepType === OrderStepType.CLOTH ||
        stepType === OrderStepType.ACCESSORIES
          ? this.prisma.orderMaterial.findMany({
              where: { orderId, deletedAt: null },
              select: {
                id: true,
                kind: true,
                customName: true,
                material: { select: { name: true } },
                breakdowns: { select: { color: true, size: true } },
              },
              orderBy: { createdAt: 'asc' },
            })
          : Promise.resolve([]),
      ]);

    const colorSet = new Set<string>();
    const sizeSet = new Set<string>();
    for (const l of order.lines) {
      if (l.color?.trim()) colorSet.add(l.color.trim());
      if (l.size?.trim()) sizeSet.add(l.size.trim());
    }

    const workshopsMap = new Map<string, string>();
    const sectionsSet = new Set<WorkshopSection>();
    for (const b of workshopBatchRows) {
      workshopsMap.set(b.workshop.id, b.workshop.name);
      sectionsSet.add(b.section);
      if (b.orderLine.color?.trim()) colorSet.add(b.orderLine.color.trim());
      if (b.orderLine.size?.trim()) sizeSet.add(b.orderLine.size.trim());
    }

    const fabrics: StepPdfOptionItem[] = [];
    const accessories: StepPdfOptionItem[] = [];
    for (const m of materialRows) {
      const label = (m.material?.name ?? m.customName ?? 'مادة').trim();
      if (m.kind === MaterialKind.FABRIC) {
        fabrics.push({ value: m.id, label });
        for (const b of m.breakdowns) {
          if (b.color?.trim()) colorSet.add(b.color.trim());
          if (b.size?.trim()) sizeSet.add(b.size.trim());
        }
      } else {
        accessories.push({ value: m.id, label });
        for (const b of m.breakdowns) {
          if (b.color?.trim()) colorSet.add(b.color.trim());
        }
      }
    }

    const patterns: StepPdfOptionItem[] = patternRows.map((p) => ({
      value: p.id,
      label: `نسخة #${p.versionNum}${p.designerName ? ` (${p.designerName})` : ''}`,
    }));

    const samples: StepPdfOptionItem[] = sampleRows.map((s) => ({
      value: s.id,
      label: `محاولة #${s.attemptNum} — ${SAMPLE_STATUS_AR[s.status]}`,
    }));

    const sampleStatuses: StepPdfOptionItem[] =
      stepType === OrderStepType.SAMPLE
        ? [
            { value: 'APPROVED', label: 'مقبولة' },
            { value: 'PENDING', label: 'قيد الانتظار' },
            { value: 'REJECTED', label: 'مرفوضة' },
          ]
        : [];

    const sections: StepPdfOptionItem[] =
      stepType === OrderStepType.WORKSHOP
        ? [
            ...(sectionsSet.size === 0 ||
            sectionsSet.has(WorkshopSection.SEWING)
              ? [{ value: 'SEWING', label: 'خياطة وتجميع' }]
              : []),
            ...(sectionsSet.size === 0 ||
            sectionsSet.has(WorkshopSection.BUTTONHOLES)
              ? [{ value: 'BUTTONHOLES', label: 'عراوي' }]
              : []),
          ]
        : [];

    const ironingStages: StepPdfOptionItem[] =
      stepType === OrderStepType.IRONING
        ? [
            { value: 'IRONING', label: 'الكوي' },
            { value: 'PACKAGING', label: 'الامبلاج' },
          ]
        : [];

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      stepType,
      stepLabel: STEP_LABELS[stepType],
      hasStepNote: Boolean(order.steps[0]?.note?.trim()),
      openHoldsCount: order.holds.length,
      colors: [...colorSet].sort((a, b) => a.localeCompare(b, 'ar')),
      sizes: sortSizes([...sizeSet]),
      workshops: [...workshopsMap.entries()]
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'ar')),
      sections,
      fabrics,
      accessories,
      patterns,
      samples,
      sampleStatuses,
      ironingStages,
    };
  }

  // ────────────────────────────────────────────────────────────────────────
  // 2. GENERATE FILTERED STEP PDF
  // ────────────────────────────────────────────────────────────────────────
  async generateStepPdf(
    orderId: string,
    stepType: OrderStepType,
    dto: ExportStepPdfDto,
  ): Promise<{ buffer: Buffer; fileBaseName: string }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: {
        customer: true,
        steps: { where: { type: stepType } },
        holds: {
          where: { status: HoldStatus.OPEN, stage: stepType },
          include: { orderLine: { select: { color: true, size: true } } },
          orderBy: { createdAt: 'desc' },
        },
        lines: {
          orderBy: [{ color: 'asc' }, { size: 'asc' }],
          select: { id: true, color: true, size: true, orderedQty: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('الطلب غير موجود');
    }

    const step = order.steps[0];
    const stepLabel = STEP_LABELS[stepType];
    const colorFilter = makeNormalizedSet(dto.colors);
    const sizeFilter = makeNormalizedSet(dto.sizes);
    const workshopFilter = makeExactSet(dto.workshopIds);
    const sectionFilter = makeExactSet(dto.sections);
    const fabricFilter = makeExactSet(dto.fabricIds);
    const accessoryFilter = makeExactSet(dto.accessoryIds);
    const patternFilter = makeExactSet(dto.patternIds);
    const sampleFilter = makeExactSet(dto.sampleIds);
    const sampleStatusFilter = makeExactSet(dto.sampleStatuses);
    const ironingStageFilter = makeExactSet(dto.ironingStages);

    const includeStepNote = dto.includeStepNote ?? true;
    const includeHolds = dto.includeHolds ?? true;
    const includePhotos = dto.includePhotos ?? true;
    const includeFiles = dto.includeFiles ?? true;
    const includeDimensions = dto.includeDimensions ?? true;
    const includeNotes = dto.includeNotes ?? true;
    const includeRollColumns = dto.includeRollColumns ?? true;
    const includeCompleted = dto.includeCompleted ?? true;
    const includeDoneSummary = dto.includeDoneSummary ?? true;
    const includeDates = dto.includeDates ?? true;
    const includeWorkshopSummary = dto.includeWorkshopSummary ?? true;
    const includeRejected = dto.includeRejected ?? true;
    const includeDeliverySummary = dto.includeDeliverySummary ?? true;
    const includeDeliveryLogs = dto.includeDeliveryLogs ?? true;
    const includeReturnLogs = dto.includeReturnLogs ?? true;
    const includeOnlyIncomplete = dto.includeOnlyIncomplete ?? false;

    const filterBadges: string[] = [];
    if (dto.colors?.length) {
      filterBadges.push(`الألوان: ${dto.colors.join('، ')}`);
    }
    if (dto.sizes?.length) {
      filterBadges.push(`المقاسات: ${dto.sizes.join('، ')}`);
    }
    if (dto.sections?.length) {
      filterBadges.push(
        `القسم: ${dto.sections.map((s) => (s === 'BUTTONHOLES' ? 'عراوي' : 'خياطة وتجميع')).join('، ')}`,
      );
    }
    if (dto.batchStatus && dto.batchStatus !== 'ALL') {
      filterBadges.push(
        `الدفعات: ${dto.batchStatus === 'OPEN' ? 'قيد العمل فقط' : 'المكتملة فقط'}`,
      );
    }
    if (includeOnlyIncomplete) {
      filterBadges.push('البنود غير المكتملة فقط');
    }

    const matchLine = (l: { color: string; size: string }) => {
      if (colorFilter && !colorFilter.has(l.color.trim().toLowerCase())) {
        return false;
      }
      if (sizeFilter && !sizeFilter.has(l.size.trim().toLowerCase())) {
        return false;
      }
      return true;
    };

    const filteredLines = order.lines.filter(matchLine);
    const filteredLineIds = new Set(filteredLines.map((l) => l.id));

    let bodyHtml = '';

    // ── PATTERN ───────────────────────────────────────────────────────────
    if (stepType === OrderStepType.PATTERN) {
      const rawPatterns = await this.prisma.pattern.findMany({
        where: { orderId, deletedAt: null },
        orderBy: { versionNum: 'desc' },
        include: {
          attachments: {
            where: { attachment: { deletedAt: null } },
            include: { attachment: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      const patterns = rawPatterns.filter(
        (p) => !patternFilter || patternFilter.has(p.id),
      );
      if (dto.patternIds?.length) {
        filterBadges.push(
          `النسخ: ${patterns.map((p) => `#${p.versionNum}`).join('، ') || '—'}`,
        );
      }

      if (patterns.length === 0) {
        bodyHtml = '<div class="empty-box">لا توجد نسخ باترون مطابقة</div>';
      } else {
        const cards = await Promise.all(
          patterns.map(async (p) => {
            const files = p.attachments.filter((a) =>
              /\.(plt|zip)$/i.test(a.attachment.key),
            );
            const photoLinks = includePhotos
              ? p.attachments.filter(
                  (a) => !/\.(plt|zip)$/i.test(a.attachment.key),
                )
              : [];
            const photoUris = (
              await Promise.all(
                photoLinks.map((a) => this.fileToDataUri(a.attachment.key)),
              )
            ).filter((u): u is string => Boolean(u));

            const lengthVal = fmtOptNum(p.length);
            const widthVal = fmtOptNum(p.width);
            const sizeVal = p.size?.trim() || null;

            return `<div class="subcard">
              <div class="subcard-head">
                <strong>نسخة #${p.versionNum}</strong>
                <span>${p.designerName ? `المصمم: ${esc(p.designerName)}` : ''}${p.receivedAt ? ` · ${fmtDate(p.receivedAt, true)}` : ''}</span>
              </div>
              ${
                includeDimensions
                  ? `<div class="dims-grid">
                      <div class="dim-box"><span class="dim-lbl">القياس</span><span class="dim-val">${esc(sizeVal || '—')}</span></div>
                      <div class="dim-box"><span class="dim-lbl">الطول</span><span class="dim-val">${esc(lengthVal || '—')}</span></div>
                      <div class="dim-box"><span class="dim-lbl">العرض</span><span class="dim-val">${esc(widthVal || '—')}</span></div>
                      <div class="dim-box"><span class="dim-lbl">مكان المد</span><span class="dim-val">${esc(p.spreadingLocation || '—')}</span></div>
                      <div class="dim-box"><span class="dim-lbl">تاريخ المد</span><span class="dim-val">${p.spreadingDate ? fmtDate(p.spreadingDate) : '—'}</span></div>
                    </div>`
                  : ''
              }
              ${includeNotes && p.note?.trim() ? `<div class="note-line"><b>ملاحظة:</b> ${esc(p.note.trim())}</div>` : ''}
              ${
                includeFiles && files.length > 0
                  ? `<div class="files-box">${files
                      .map((f) => {
                        const name =
                          f.attachment.key.split('/').pop() || f.attachmentId;
                        return `<div class="file-row">📎 <b>${esc(name)}</b>${f.note?.trim() ? ` — ${esc(f.note.trim())}` : ''}</div>`;
                      })
                      .join('')}</div>`
                  : ''
              }
              ${
                photoUris.length > 0
                  ? `<div class="photo-grid">${photoUris
                      .map(
                        (uri) =>
                          `<div class="photo-card"><img src="${uri}" alt="" /></div>`,
                      )
                      .join('')}</div>`
                  : ''
              }
            </div>`;
          }),
        );
        bodyHtml = `<div class="cards-grid${patterns.length > 1 ? ' two-col' : ''}">${cards.join('')}</div>`;
      }
    }

    // ── SAMPLE ────────────────────────────────────────────────────────────
    else if (stepType === OrderStepType.SAMPLE) {
      const rawSamples = await this.prisma.sample.findMany({
        where: { orderId, deletedAt: null },
        orderBy: { attemptNum: 'desc' },
        include: {
          createdBy: { select: { fullName: true } },
          attachments: {
            where: { attachment: { deletedAt: null } },
            include: { attachment: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      const samples = rawSamples.filter((s) => {
        if (sampleFilter && !sampleFilter.has(s.id)) return false;
        if (sampleStatusFilter && !sampleStatusFilter.has(s.status)) {
          return false;
        }
        return true;
      });
      if (dto.sampleStatuses?.length) {
        filterBadges.push(
          `الحالة: ${dto.sampleStatuses.map((st) => SAMPLE_STATUS_AR[st]).join('، ')}`,
        );
      }

      if (samples.length === 0) {
        bodyHtml = '<div class="empty-box">لا توجد محاولات مساطر مطابقة</div>';
      } else {
        const cards = await Promise.all(
          samples.map(async (s) => {
            const uris = includePhotos
              ? (
                  await Promise.all(
                    s.attachments.map((a) =>
                      this.fileToDataUri(a.attachment.key),
                    ),
                  )
                ).filter((u): u is string => Boolean(u))
              : [];
            const worker =
              s.performedBy?.trim() || s.createdBy?.fullName?.trim() || '';
            const pillCls =
              s.status === SampleStatus.APPROVED
                ? 'pill-ok'
                : s.status === SampleStatus.REJECTED
                  ? 'pill-bad'
                  : 'pill-muted';

            return `<div class="subcard">
              <div class="subcard-head">
                <strong>محاولة #${s.attemptNum}${worker ? ` · ${esc(worker)}` : ''}</strong>
                <span class="pill ${pillCls}">${esc(SAMPLE_STATUS_AR[s.status])}</span>
              </div>
              ${includeDates && s.sampleDate ? `<div class="meta-line">التاريخ: ${fmtDate(s.sampleDate)}</div>` : ''}
              ${includeNotes && s.note?.trim() ? `<div class="note-line"><b>ملاحظة:</b> ${esc(s.note.trim())}</div>` : ''}
              ${includeNotes && s.decisionNote?.trim() ? `<div class="note-line"><b>قرار الزبون:</b> ${esc(s.decisionNote.trim())}</div>` : ''}
              ${
                uris.length > 0
                  ? `<div class="photo-grid">${uris
                      .map(
                        (uri) =>
                          `<div class="photo-card"><img src="${uri}" alt="" /></div>`,
                      )
                      .join('')}</div>`
                  : ''
              }
            </div>`;
          }),
        );
        bodyHtml = `<div class="cards-stack">${cards.join('')}</div>`;
      }
    }

    // ── CLOTH ─────────────────────────────────────────────────────────────
    else if (stepType === OrderStepType.CLOTH) {
      const fabrics = await this.prisma.orderMaterial.findMany({
        where: {
          orderId,
          kind: MaterialKind.FABRIC,
          deletedAt: null,
          ...(fabricFilter ? { id: { in: [...fabricFilter] } } : {}),
        },
        include: {
          material: {
            select: {
              name: true,
              unit: true,
              supplier: true,
              variants: {
                where: { deletedAt: null },
                select: {
                  id: true,
                  color: true,
                  height: true,
                  rolls: true,
                  rollsCount: true,
                  weight: true,
                  meters: true,
                },
              },
            },
          },
          breakdowns: true,
        },
        orderBy: { createdAt: 'asc' },
      });

      if (dto.fabricIds?.length) {
        filterBadges.push(
          `الأقمشة: ${fabrics.map((f) => f.material?.name ?? f.customName ?? 'قماش').join('، ') || '—'}`,
        );
      }

      const blocks = fabrics
        .map((f) => {
          const name = f.material?.name ?? f.customName ?? 'قماش';
          const supplier = f.material?.supplier?.trim() || null;
          const bds = f.breakdowns.filter((b) => {
            if (colorFilter && !colorFilter.has(b.color.trim().toLowerCase())) {
              return false;
            }
            if (
              sizeFilter &&
              !sizeFilter.has((b.size ?? '').trim().toLowerCase())
            ) {
              return false;
            }
            return true;
          });
          if (bds.length === 0) return '';

          const byColor = new Map<string, typeof bds>();
          const sizeSet = new Set<string>();
          for (const b of bds) {
            const k = b.color.trim().toLowerCase();
            const list = byColor.get(k) ?? [];
            list.push(b);
            byColor.set(k, list);
            sizeSet.add((b.size ?? '').trim() || '—');
          }
          const sizes = sortSizes([...sizeSet]);
          const colTotals = new Map<string, number>();
          for (const sz of sizes) colTotals.set(sz, 0);

          let grandPieces = 0;
          let totalRolls = 0;
          let totalWeight = 0;
          let totalMeters = 0;

          const rows = [...byColor.values()]
            .map((group, idx) => {
              const first = group[0];
              const bySize = new Map<string, number>();
              let rowSum = 0;
              for (const b of group) {
                const sz = (b.size ?? '').trim() || '—';
                const q = Number(b.quantity || 0);
                bySize.set(sz, (bySize.get(sz) ?? 0) + q);
                colTotals.set(sz, (colTotals.get(sz) ?? 0) + q);
                rowSum += q;
              }
              grandPieces += rowSum;

              const variant =
                (first.materialVariantId
                  ? f.material?.variants.find(
                      (v) => v.id === first.materialVariantId,
                    )
                  : null) ??
                f.material?.variants.find(
                  (v) =>
                    v.color.trim().toLowerCase() ===
                    first.color.trim().toLowerCase(),
                );
              const rollsVal =
                variant?.rollsCount != null
                  ? Number(variant.rollsCount)
                  : Array.isArray(variant?.rolls)
                    ? variant.rolls.length
                    : null;
              const weightVal =
                variant?.weight != null ? Number(variant.weight) : null;
              const lengthVal =
                first.height != null
                  ? Number(first.height)
                  : variant?.height != null
                    ? Number(variant.height)
                    : variant?.meters != null
                      ? Number(variant.meters)
                      : null;

              if (rollsVal != null) totalRolls = round3(totalRolls + rollsVal);
              if (weightVal != null) {
                totalWeight = round3(totalWeight + weightVal);
              }
              if (lengthVal != null) {
                totalMeters = round3(totalMeters + lengthVal);
              }

              return `<tr${idx % 2 === 1 ? ' class="alt-row"' : ''}>
                <td><b>${esc(first.color)}</b></td>
                ${sizes
                  .map((sz) => {
                    const v = bySize.get(sz) ?? 0;
                    return `<td class="num">${v > 0 ? fmtNum(v) : '<span class="zero">·</span>'}</td>`;
                  })
                  .join('')}
                <td class="num"><b>${fmtNum(rowSum)}</b></td>
                ${
                  includeRollColumns
                    ? `<td class="num">${rollsVal != null ? fmtNum(rollsVal) : '—'}</td>
                       <td class="num">${weightVal != null ? fmtNum(weightVal) : '—'}</td>
                       <td class="num">${lengthVal != null ? fmtNum(lengthVal) : '—'}</td>`
                    : ''
                }
              </tr>`;
            })
            .join('');

          return `<div class="subcard">
            <div class="subcard-head">
              <strong>${esc(name)}</strong>
              ${supplier ? `<span>المورد: ${esc(supplier)}</span>` : ''}
            </div>
            <table>
              <thead>
                <tr>
                  <th>اللون</th>
                  ${sizes.map((sz) => `<th class="num">${esc(sz)}</th>`).join('')}
                  <th class="num">المجموع</th>
                  ${
                    includeRollColumns
                      ? '<th class="num">رول</th><th class="num">الوزن</th><th class="num">الطول</th>'
                      : ''
                  }
                </tr>
              </thead>
              <tbody>${rows}</tbody>
              <tfoot>
                <tr>
                  <td>الإجمالي</td>
                  ${sizes.map((sz) => `<td class="num">${fmtNum(colTotals.get(sz) ?? 0)}</td>`).join('')}
                  <td class="num">${fmtNum(grandPieces)}</td>
                  ${
                    includeRollColumns
                      ? `<td class="num">${totalRolls > 0 ? fmtNum(totalRolls) : '—'}</td>
                         <td class="num">${totalWeight > 0 ? fmtNum(totalWeight) : '—'}</td>
                         <td class="num">${totalMeters > 0 ? fmtNum(totalMeters) : '—'}</td>`
                      : ''
                  }
                </tr>
              </tfoot>
            </table>
          </div>`;
        })
        .filter(Boolean);

      bodyHtml = blocks.length
        ? `<div class="cards-stack">${blocks.join('')}</div>`
        : '<div class="empty-box">لا توجد أقمشة مطابقة للفلاتر المحددة</div>';
    }

    // ── ACCESSORIES ───────────────────────────────────────────────────────
    else if (stepType === OrderStepType.ACCESSORIES) {
      const [materials, prepRecords, prepBatches] = await Promise.all([
        this.prisma.orderMaterial.findMany({
          where: { orderId, deletedAt: null },
          include: {
            material: { select: { name: true, unit: true } },
            breakdowns: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.accessoryPrepRecord.findMany({
          where: { orderId, orderMaterial: { deletedAt: null } },
          select: {
            orderMaterialId: true,
            accessoryColor: true,
            clothColor: true,
            sourcePool: true,
            quantity: true,
            processName: true,
          },
        }),
        this.prisma.accessoryPrepBatch.findMany({
          where: { orderId, orderMaterial: { deletedAt: null } },
          select: {
            orderMaterialId: true,
            accessoryColor: true,
            clothColor: true,
            sourcePool: true,
            sentQty: true,
            processName: true,
            receipts: { select: { readyQty: true, needsFixQty: true } },
          },
        }),
      ]);

      const fabrics = materials.filter((m) => m.kind === MaterialKind.FABRIC);
      const accessories = materials.filter(
        (m) =>
          (m.kind === MaterialKind.ACCESSORY ||
            m.kind === MaterialKind.ACCESSORY_ASSEMBLY) &&
          (!accessoryFilter || accessoryFilter.has(m.id)),
      );

      if (dto.accessoryIds?.length) {
        filterBadges.push(
          `الإكسسوارات: ${accessories.map((a) => a.material?.name ?? a.customName ?? 'إكسسوار').join('، ') || '—'}`,
        );
      }

      const piecesByClothColor = new Map<string, number>();
      for (const f of fabrics) {
        for (const b of f.breakdowns) {
          const k = b.color.trim().toLowerCase();
          piecesByClothColor.set(
            k,
            (piecesByClothColor.get(k) ?? 0) + Number(b.quantity || 0),
          );
        }
      }

      const pKey = (
        omId: string,
        accColor: string,
        clothColor?: string | null,
      ) =>
        `${omId}\0${accColor.trim().toLowerCase()}\0${(clothColor ?? '').trim().toLowerCase()}`;

      type Seed = {
        key: string;
        omId: string;
        name: string;
        unit: string;
        qtyPerPiece: number | null;
        accColor: string;
        clothColor: string | null;
        neededQty: number;
        note: string | null;
      };
      const seedMap = new Map<string, Seed>();

      for (const om of accessories) {
        const name = om.material?.name ?? om.customName ?? 'إكسسوار';
        const note = om.note?.trim() || null;
        if (om.breakdowns.length === 0) {
          const accColor = om.customColor?.trim() || 'افتراضي';
          const k = pKey(om.id, accColor, '');
          seedMap.set(k, {
            key: k,
            omId: om.id,
            name,
            unit: om.unit,
            qtyPerPiece: null,
            accColor,
            clothColor: null,
            neededQty: round3(Number(om.quantity || 0)),
            note,
          });
          continue;
        }
        for (const b of om.breakdowns) {
          const accColor = b.color.trim();
          const perPiece = b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null;
          const linked = b.clothColors?.length
            ? b.clothColors
            : b.clothColor
              ? [b.clothColor]
              : [];
          if (linked.length > 0) {
            for (const cc of linked) {
              const clean = cc.trim();
              if (!clean) continue;
              const k = pKey(om.id, accColor, clean);
              const clothPieces =
                piecesByClothColor.get(clean.toLowerCase()) ?? 0;
              const needed =
                perPiece != null
                  ? round3(clothPieces * perPiece)
                  : round3(Number(b.quantity || 0) / linked.length);
              const prev = seedMap.get(k);
              if (prev) prev.neededQty = round3(prev.neededQty + needed);
              else {
                seedMap.set(k, {
                  key: k,
                  omId: om.id,
                  name,
                  unit: om.unit,
                  qtyPerPiece: perPiece,
                  accColor,
                  clothColor: clean,
                  neededQty: needed,
                  note,
                });
              }
            }
          } else {
            const k = pKey(om.id, accColor, '');
            const needed = round3(Number(b.quantity || 0));
            const prev = seedMap.get(k);
            if (prev) prev.neededQty = round3(prev.neededQty + needed);
            else {
              seedMap.set(k, {
                key: k,
                omId: om.id,
                name,
                unit: om.unit,
                qtyPerPiece: perPiece,
                accColor,
                clothColor: null,
                neededQty: needed,
                note,
              });
            }
          }
        }
      }

      const items = [...seedMap.values()]
        .filter((s) => {
          if (!colorFilter) return true;
          return (
            colorFilter.has(s.accColor.toLowerCase()) ||
            (s.clothColor ? colorFilter.has(s.clothColor.toLowerCase()) : false)
          );
        })
        .map((s) => {
          const recs = prepRecords.filter(
            (r) =>
              pKey(r.orderMaterialId, r.accessoryColor, r.clothColor) === s.key,
          );
          const bats = prepBatches.filter(
            (b) =>
              pKey(b.orderMaterialId, b.accessoryColor, b.clothColor) === s.key,
          );
          let directNot = 0;
          let directFix = 0;
          for (const r of recs) {
            const q = Number(r.quantity || 0);
            if (r.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
              directFix += q;
            } else {
              directNot += q;
            }
          }
          let sentNot = 0;
          let sentFix = 0;
          let recReady = 0;
          let recFix = 0;
          for (const b of bats) {
            const q = Number(b.sentQty || 0);
            if (b.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
              sentFix += q;
            } else {
              sentNot += q;
            }
            for (const r of b.receipts) {
              recReady += Number(r.readyQty || 0);
              recFix += Number(r.needsFixQty || 0);
            }
          }
          const converts =
            isMeterUnit(s.unit) && s.qtyPerPiece != null && s.qtyPerPiece > 0;
          const div = converts ? s.qtyPerPiece! : 1;
          const neededQty = round3(s.neededQty / div);
          const readyQty = round3((directNot + directFix + recReady) / div);
          const inPrepQty = round3(
            Math.max(0, sentNot + sentFix - (recReady + recFix)) / div,
          );
          const needsFixQty = round3(
            Math.max(0, recFix - sentFix - directFix) / div,
          );
          const notSentQty = round3(
            Math.max(0, s.neededQty - directNot - sentNot) / div,
          );
          const isDone =
            neededQty > 0 &&
            readyQty >= neededQty - 0.001 &&
            inPrepQty <= 0.001 &&
            needsFixQty <= 0.001 &&
            notSentQty <= 0.001;

          return {
            ...s,
            displayUnit: converts ? 'قطعة' : s.unit,
            neededQty,
            inPrepQty,
            readyQty,
            needsFixQty,
            isDone,
          };
        });

      const visible = includeCompleted ? items : items.filter((i) => !i.isDone);
      const doneItems = items.filter((i) => i.isDone);

      if (visible.length === 0 && doneItems.length === 0) {
        bodyHtml =
          '<div class="empty-box">لا توجد إكسسوارات مطابقة للفلاتر المحددة</div>';
      } else {
        const showFix = visible.some((i) => i.needsFixQty > 0);
        const byMat = new Map<string, typeof visible>();
        for (const it of visible) {
          const list = byMat.get(it.omId) ?? [];
          list.push(it);
          byMat.set(it.omId, list);
        }

        const rowsHtml = [...byMat.values()]
          .map((group) => {
            const first = group[0];
            const gNeeded = round3(group.reduce((s, r) => s + r.neededQty, 0));
            const head = `<tr class="group-row"><td colspan="${showFix ? 5 : 4}"><b>${esc(first.name)}</b>${includeNotes && first.note ? ` · <span class="sub">${esc(first.note)}</span>` : ''} — <span class="num-primary">${fmtNum(gNeeded)} ${esc(first.displayUnit)}</span></td></tr>`;
            const body = group
              .map(
                (it) => `<tr>
                  <td>${esc(it.accColor)}${it.clothColor ? ` <span class="sub">(${esc(it.clothColor)})</span>` : ''}${it.isDone ? ' <span class="pill pill-ok">مكتمل</span>' : ''}</td>
                  <td class="num"><b>${fmtNum(it.neededQty)}</b></td>
                  <td class="num ${it.inPrepQty > 0 ? 'num-wn' : ''}">${fmtNum(it.inPrepQty)}</td>
                  <td class="num num-ok">${fmtNum(it.readyQty)}</td>
                  ${showFix ? `<td class="num ${it.needsFixQty > 0 ? 'num-bad' : ''}">${fmtNum(it.needsFixQty)}</td>` : ''}
                </tr>`,
              )
              .join('');
            return head + body;
          })
          .join('');

        const totNeeded = round3(visible.reduce((s, i) => s + i.neededQty, 0));
        const totInPrep = round3(visible.reduce((s, i) => s + i.inPrepQty, 0));
        const totReady = round3(visible.reduce((s, i) => s + i.readyQty, 0));
        const totFix = round3(visible.reduce((s, i) => s + i.needsFixQty, 0));

        const tableHtml =
          visible.length > 0
            ? `<table>
                <thead>
                  <tr>
                    <th>اللون · القماش</th>
                    <th class="num">مطلوب</th>
                    <th class="num">مرسل</th>
                    <th class="num">جاهز</th>
                    ${showFix ? '<th class="num">تعديل</th>' : ''}
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
                <tfoot>
                  <tr>
                    <td>الإجمالي</td>
                    <td class="num">${fmtNum(totNeeded)}</td>
                    <td class="num">${fmtNum(totInPrep)}</td>
                    <td class="num">${fmtNum(totReady)}</td>
                    ${showFix ? `<td class="num">${fmtNum(totFix)}</td>` : ''}
                  </tr>
                </tfoot>
              </table>`
            : '<div class="done-banner">✓ جميع الإكسسوارات المحددة مكتملة</div>';

        const doneHtml =
          includeDoneSummary && !includeCompleted && doneItems.length > 0
            ? `<div class="done-banner">✓ مكتمل ومخفي (${doneItems.length} بنود)</div>`
            : '';

        bodyHtml = tableHtml + doneHtml;
      }
    }

    // ── CUTTING ───────────────────────────────────────────────────────────
    else if (stepType === OrderStepType.CUTTING) {
      const cutLines = await this.prisma.orderLine.findMany({
        where: { orderId },
        orderBy: [{ color: 'asc' }, { size: 'asc' }],
        include: {
          cuttingRecords: { select: { quantity: true, createdAt: true } },
        },
      });

      const rows = cutLines
        .filter(matchLine)
        .map((l) => {
          const cutQty = l.cuttingRecords.reduce((s, r) => s + r.quantity, 0);
          const maxTs = l.cuttingRecords
            .filter((r) => r.quantity > 0)
            .reduce<number | null>((max, r) => {
              const t = new Date(r.createdAt).getTime();
              return max === null || t > max ? t : max;
            }, null);
          const holdQty = order.holds
            .filter((h) => h.orderLineId === l.id)
            .reduce((s, h) => s + h.quantity, 0);
          return {
            color: l.color,
            size: l.size,
            orderedQty: l.orderedQty,
            cutQty,
            maxTs,
            holdQty,
          };
        })
        .filter((r) => !includeOnlyIncomplete || r.cutQty < r.orderedQty);

      bodyHtml = renderMatrixTable(
        rows,
        (r) => ({
          done: r.cutQty,
          bad: includeHolds ? r.holdQty : 0,
          badTag: '!',
        }),
        includeDates
          ? {
              header: 'آخر قص',
              cellForGroup: (g) => {
                const ts = g.reduce<number | null>(
                  (m, x) =>
                    x.maxTs !== null && (m === null || x.maxTs > m)
                      ? x.maxTs
                      : m,
                  null,
                );
                return ts !== null ? fmtDate(new Date(ts)) : '—';
              },
              footer: '—',
            }
          : undefined,
      );
    }

    // ── WORKSHOP ──────────────────────────────────────────────────────────
    else if (stepType === OrderStepType.WORKSHOP) {
      const allBatches = await this.prisma.workshopBatch.findMany({
        where: { orderId },
        include: {
          workshop: { select: { id: true, name: true } },
          orderLine: { select: { color: true, size: true } },
          receipts: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      });

      const selectedWorkshopNames = new Set<string>();
      const batches = allBatches.filter((b) => {
        if (!filteredLineIds.has(b.orderLineId)) return false;
        if (workshopFilter && !workshopFilter.has(b.workshopId)) return false;
        if (sectionFilter && !sectionFilter.has(b.section)) return false;
        const rec = b.receipts.reduce((s, r) => s + r.quantity, 0);
        const rem = Math.max(0, b.sentQty - rec);
        if (dto.batchStatus === 'OPEN' && rem === 0) return false;
        if (dto.batchStatus === 'COMPLETED' && rem > 0) return false;
        selectedWorkshopNames.add(b.workshop.name);
        return true;
      });

      if (dto.workshopIds?.length) {
        filterBadges.push(
          `المشاغل: ${[...selectedWorkshopNames].join('، ') || '—'}`,
        );
      }

      if (batches.length === 0) {
        bodyHtml =
          '<div class="empty-box">لا توجد دفعات مشاغل مطابقة للفلاتر المحددة</div>';
      } else {
        const bySize = new Map<
          string,
          { label: string; list: typeof batches }
        >();
        for (const b of batches) {
          const label = (b.orderLine.size ?? '').trim() || '—';
          const k = label.toUpperCase();
          const g = bySize.get(k) ?? { label, list: [] };
          g.list.push(b);
          bySize.set(k, g);
        }

        let totSent = 0;
        let totRec = 0;
        let totRem = 0;

        const bodiesHtml = sortSizes([...bySize.keys()])
          .map((k, gIdx) => {
            const group = bySize.get(k)!;
            const sorted = [...group.list].sort(
              (a, b) =>
                a.orderLine.color.localeCompare(b.orderLine.color, 'ar') ||
                new Date(b.createdAt).getTime() -
                  new Date(a.createdAt).getTime(),
            );
            const altCls = gIdx % 2 === 1 ? ' class="alt-row"' : '';
            return sorted
              .map((b, rIdx) => {
                const rec = b.receipts.reduce((s, r) => s + r.quantity, 0);
                const rem = Math.max(0, b.sentQty - rec);
                totSent += b.sentQty;
                totRec += rec;
                totRem += rem;
                const dates = [
                  ...new Set(b.receipts.map((r) => fmtDate(r.createdAt))),
                ].join('، ');
                const secLabel =
                  b.section === WorkshopSection.BUTTONHOLES ? 'عراوي' : 'خياطة';

                return `<tr${altCls}>
                  ${
                    rIdx === 0
                      ? `<td class="num size-cell" rowspan="${sorted.length}">${esc(group.label)}</td>`
                      : ''
                  }
                  <td><b>${esc(b.workshop.name)}</b> <span class="sub">(${secLabel})</span>${includeNotes && b.note?.trim() ? ` · <span class="sub">${esc(b.note.trim())}</span>` : ''}</td>
                  ${includeDates ? `<td class="num">${dates || '—'}</td>` : ''}
                  <td>${esc(b.orderLine.color)}</td>
                  <td class="num">${b.sentQty}</td>
                  <td class="num ${rem > 0 ? 'num-wn' : ''}">${rem}</td>
                  <td class="num num-ok">${rec}</td>
                </tr>`;
              })
              .join('');
          })
          .join('');

        let summaryHtml = '';
        if (includeWorkshopSummary) {
          const map = new Map<
            string,
            { name: string; sent: number; rec: number; rem: number }
          >();
          for (const b of batches) {
            const rec = b.receipts.reduce((s, r) => s + r.quantity, 0);
            const rem = Math.max(0, b.sentQty - rec);
            const cur = map.get(b.workshopId) ?? {
              name: b.workshop.name,
              sent: 0,
              rec: 0,
              rem: 0,
            };
            cur.sent += b.sentQty;
            cur.rec += rec;
            cur.rem += rem;
            map.set(b.workshopId, cur);
          }
          const rows = [...map.values()].sort((a, b) => b.sent - a.sent);
          summaryHtml = `<div class="subcard" style="margin-top:10px;">
            <div class="subcard-head"><strong>ملخص المشاغل</strong></div>
            <table>
              <thead>
                <tr>
                  <th>المشغل</th>
                  <th class="num">مرسل</th>
                  <th class="num">لديه</th>
                  <th class="num">جاهز</th>
                </tr>
              </thead>
              <tbody>
                ${rows
                  .map(
                    (ws, i) => `<tr${i % 2 === 1 ? ' class="alt-row"' : ''}>
                      <td><b>${esc(ws.name)}</b></td>
                      <td class="num">${ws.sent}</td>
                      <td class="num ${ws.rem > 0 ? 'num-wn' : ''}">${ws.rem}</td>
                      <td class="num num-ok">${ws.rec}</td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
              <tfoot>
                <tr>
                  <td>الإجمالي</td>
                  <td class="num">${totSent}</td>
                  <td class="num">${totRem}</td>
                  <td class="num">${totRec}</td>
                </tr>
              </tfoot>
            </table>
          </div>`;
        }

        bodyHtml = `<table>
          <thead>
            <tr>
              <th class="num">المقاس</th>
              <th>المشغل</th>
              ${includeDates ? '<th class="num">تاريخ الاستلام</th>' : ''}
              <th>اللون</th>
              <th class="num">مرسل</th>
              <th class="num">لديه</th>
              <th class="num">جاهز</th>
            </tr>
          </thead>
          <tbody>${bodiesHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="${includeDates ? 4 : 3}">الإجمالي</td>
              <td class="num">${totSent}</td>
              <td class="num">${totRem}</td>
              <td class="num">${totRec}</td>
            </tr>
          </tfoot>
        </table>${summaryHtml}`;
      }
    }

    // ── IRONING & PACKAGING ───────────────────────────────────────────────
    else if (stepType === OrderStepType.IRONING) {
      const showIron = !ironingStageFilter || ironingStageFilter.has('IRONING');
      const showPack =
        !ironingStageFilter || ironingStageFilter.has('PACKAGING');

      const ironLines = await this.prisma.orderLine.findMany({
        where: { orderId },
        orderBy: [{ color: 'asc' }, { size: 'asc' }],
        include: {
          workshopBatches: {
            include: { receipts: { select: { quantity: true } } },
          },
          ironingRecords: { select: { quantity: true } },
          packagingRecords: { select: { quantity: true } },
        },
      });

      const stats = ironLines.filter(matchLine).map((l) => {
        const wsRec = l.workshopBatches.reduce(
          (s, b) => s + b.receipts.reduce((x, r) => x + r.quantity, 0),
          0,
        );
        const ironQty = l.ironingRecords.reduce((s, r) => s + r.quantity, 0);
        const packQty = l.packagingRecords.reduce((s, r) => s + r.quantity, 0);
        return {
          color: l.color,
          size: l.size,
          orderedQty: l.orderedQty,
          wsRec,
          ironQty,
          packQty,
        };
      });

      const parts: string[] = [];
      if (showIron) {
        const rows = stats.filter(
          (r) => !includeOnlyIncomplete || r.ironQty < r.orderedQty,
        );
        parts.push(`<div class="subcard">
          <div class="subcard-head"><strong>الكوي</strong></div>
          ${renderMatrixTable(rows, (r) => ({ done: r.ironQty }))}
        </div>`);
      }
      if (showPack) {
        const rows = stats.filter(
          (r) => !includeOnlyIncomplete || r.packQty < r.orderedQty,
        );
        parts.push(`<div class="subcard">
          <div class="subcard-head"><strong>الامبلاج</strong></div>
          ${renderMatrixTable(rows, (r) => ({ done: r.packQty }))}
        </div>`);
      }
      bodyHtml = parts.length
        ? `<div class="cards-stack">${parts.join('')}</div>`
        : '<div class="empty-box">لم يتم اختيار مرحلة</div>';
    }

    // ── ACCESSORY FITTING ─────────────────────────────────────────────────
    else if (stepType === OrderStepType.ACCESSORY_FITTING) {
      const fitLines = await this.prisma.orderLine.findMany({
        where: { orderId },
        orderBy: [{ color: 'asc' }, { size: 'asc' }],
        include: {
          accessoryFittingRecords: { select: { quantity: true } },
        },
      });

      const rows = fitLines
        .filter(matchLine)
        .map((l) => ({
          color: l.color,
          size: l.size,
          orderedQty: l.orderedQty,
          fittedQty: l.accessoryFittingRecords.reduce(
            (s, r) => s + r.quantity,
            0,
          ),
        }))
        .filter((r) => !includeOnlyIncomplete || r.fittedQty < r.orderedQty);

      bodyHtml = renderMatrixTable(rows, (r) => ({ done: r.fittedQty }));
    }

    // ── FINAL CHECK ───────────────────────────────────────────────────────
    else if (stepType === OrderStepType.FINAL_CHECK) {
      const qcLines = await this.prisma.orderLine.findMany({
        where: { orderId },
        orderBy: [{ color: 'asc' }, { size: 'asc' }],
        include: {
          qualityChecks: { select: { passedQty: true, rejectedQty: true } },
        },
      });

      const rows = qcLines
        .filter(matchLine)
        .map((l) => ({
          color: l.color,
          size: l.size,
          orderedQty: l.orderedQty,
          passed: l.qualityChecks.reduce((s, q) => s + q.passedQty, 0),
          rejected: l.qualityChecks.reduce((s, q) => s + q.rejectedQty, 0),
        }))
        .filter((r) => !includeOnlyIncomplete || r.passed < r.orderedQty);

      bodyHtml = renderMatrixTable(rows, (r) => ({
        done: r.passed,
        bad: includeRejected ? r.rejected : 0,
        badTag: '-',
      }));
    }

    // ── DELIVERY & RETURNS ────────────────────────────────────────────────
    else if (stepType === OrderStepType.DELIVERY) {
      const [delLines, deliveries, returns] = await Promise.all([
        this.prisma.orderLine.findMany({
          where: { orderId },
          orderBy: [{ color: 'asc' }, { size: 'asc' }],
          include: {
            deliveryItems: { select: { quantity: true } },
            returnItems: { select: { quantity: true } },
          },
        }),
        this.prisma.delivery.findMany({
          where: { orderId },
          orderBy: { createdAt: 'desc' },
          include: { items: true },
        }),
        this.prisma.return.findMany({
          where: { orderId },
          orderBy: { createdAt: 'desc' },
          include: { items: true },
        }),
      ]);

      const lineLookup = new Map(order.lines.map((l) => [l.id, l]));
      const parts: string[] = [];

      if (includeDeliverySummary) {
        const rows = delLines
          .filter(matchLine)
          .map((l) => ({
            color: l.color,
            size: l.size,
            orderedQty: l.orderedQty,
            delivered: l.deliveryItems.reduce((s, it) => s + it.quantity, 0),
            returned: l.returnItems.reduce((s, it) => s + it.quantity, 0),
          }))
          .filter((r) => !includeOnlyIncomplete || r.delivered < r.orderedQty);

        parts.push(`<div class="subcard">
          <div class="subcard-head"><strong>ملخص التسليم</strong></div>
          ${renderMatrixTable(rows, (r) => ({
            done: r.delivered,
            bad: r.returned,
            badTag: '↩',
          }))}
        </div>`);
      }

      if (includeDeliveryLogs) {
        const matchingDeliveries = deliveries
          .map((d) => ({
            ...d,
            items: d.items.filter((it) => filteredLineIds.has(it.orderLineId)),
          }))
          .filter((d) => d.items.length > 0);

        if (matchingDeliveries.length > 0) {
          parts.push(`<div class="subcard">
            <div class="subcard-head"><strong>سجل التسليمات (${matchingDeliveries.length})</strong></div>
            <table>
              <thead><tr><th>التاريخ</th><th>القطع والملاحظة</th></tr></thead>
              <tbody>
                ${matchingDeliveries
                  .map((d, i) => {
                    const txt = d.items
                      .map((it) => {
                        const ln = lineLookup.get(it.orderLineId);
                        return ln
                          ? `${esc(ln.color)} (${esc(ln.size)}): <b>${it.quantity}</b>`
                          : `${it.quantity}`;
                      })
                      .join('، ');
                    return `<tr${i % 2 === 1 ? ' class="alt-row"' : ''}>
                      <td class="num">${fmtDate(d.createdAt)}</td>
                      <td>${txt}${includeNotes && d.note?.trim() ? ` · <span class="sub">${esc(d.note.trim())}</span>` : ''}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>`);
        }
      }

      if (includeReturnLogs) {
        const matchingReturns = returns
          .map((r) => ({
            ...r,
            items: r.items.filter((it) => filteredLineIds.has(it.orderLineId)),
          }))
          .filter((r) => r.items.length > 0);

        if (matchingReturns.length > 0) {
          parts.push(`<div class="subcard">
            <div class="subcard-head"><strong>سجل المرتجعات (${matchingReturns.length})</strong></div>
            <table>
              <thead><tr><th>التاريخ</th><th>البنود والسبب</th></tr></thead>
              <tbody>
                ${matchingReturns
                  .map((r, i) => {
                    const txt = r.items
                      .map((it) => {
                        const ln = lineLookup.get(it.orderLineId);
                        return `${ln ? `${esc(ln.color)} (${esc(ln.size)})` : 'بند'}: <b>${it.quantity}</b> (${esc(DISPOSITION_AR[it.disposition])})`;
                      })
                      .join('، ');
                    return `<tr${i % 2 === 1 ? ' class="alt-row"' : ''}>
                      <td class="num">${fmtDate(r.createdAt)}</td>
                      <td>${txt}${includeNotes && r.reason?.trim() ? ` · <span class="sub">${esc(r.reason.trim())}</span>` : ''}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>`);
        }
      }

      bodyHtml = parts.length
        ? `<div class="cards-stack">${parts.join('')}</div>`
        : '<div class="empty-box">لا توجد بيانات تسليم مطابقة</div>';
    }

    const stepHolds = includeHolds
      ? order.holds.filter((h) => filteredLineIds.has(h.orderLineId))
      : [];

    const holdsHtml =
      stepHolds.length > 0
        ? `<div class="holds-box">
            <div class="holds-title">المعلقات المفتوحة في هذه المرحلة (${stepHolds.length})</div>
            ${stepHolds
              .map(
                (h) =>
                  `<div class="hold-row">• <b>${esc(h.orderLine.color)} (${esc(h.orderLine.size)})</b> — ${h.quantity} قطعة: ${esc(h.reason)}</div>`,
              )
              .join('')}
          </div>`
        : '';

    const stepNoteHtml =
      includeStepNote && step?.note?.trim()
        ? `<div class="step-note"><b>ملاحظة المرحلة:</b> ${esc(step.note.trim())}</div>`
        : '';

    const filtersBarHtml =
      filterBadges.length > 0
        ? `<div class="filters-bar">
            <span class="filters-lbl">الفلاتر المطبّقة:</span>
            ${filterBadges.map((b) => `<span class="filter-chip">${esc(b)}</span>`).join('')}
          </div>`
        : '';

    const exportTimestamp = fmtDate(new Date(), true);
    const modelCode = order.orderNumber.trim().replace(/^ORD-/i, 'O-');

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4; margin: 10mm 10mm 12mm 10mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #1E293B;
      background: #FFF;
      font-size: 11px;
      line-height: 1.4;
      direction: rtl;
    }
    .header {
      border: 1px solid #CFDDF0;
      border-top: 3px solid #1D4ED8;
      border-radius: 6px;
      padding: 8px 10px;
      background: #F8FAFD;
      margin-bottom: 10px;
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      gap: 8px;
    }
    .header-title {
      font-size: 15px;
      font-weight: 800;
      color: #1D4ED8;
      margin: 0;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
    }
    .info-box {
      background: #FFF;
      border: 1px solid #DCE6F3;
      border-radius: 4px;
      padding: 4px 7px;
    }
    .info-lbl { display: block; font-size: 9px; color: #64748B; }
    .info-val { display: block; font-size: 11.5px; font-weight: 700; color: #1E293B; }

    .filters-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
      margin-bottom: 8px;
      padding: 5px 8px;
      background: #EEF4FF;
      border: 1px solid #C7D8FA;
      border-radius: 5px;
      font-size: 10px;
    }
    .filters-lbl { font-weight: 700; color: #1E3A8A; }
    .filter-chip {
      background: #FFF;
      border: 1px solid #BFDBFE;
      border-radius: 999px;
      padding: 1px 8px;
      color: #1D4ED8;
      font-weight: 600;
    }

    .step-note {
      margin-bottom: 8px;
      padding: 6px 10px;
      background: #F8FAFD;
      border-right: 3px solid #1D4ED8;
      border-radius: 4px;
      font-size: 10.5px;
    }
    .holds-box {
      margin-bottom: 10px;
      padding: 6px 10px;
      background: #FBEAEA;
      border: 1px solid #E5B4B4;
      border-radius: 5px;
      color: #9F1D25;
      font-size: 10px;
    }
    .holds-title { font-weight: 800; margin-bottom: 3px; }
    .hold-row { margin-bottom: 2px; }

    .cards-stack { display: flex; flex-direction: column; gap: 10px; }
    .cards-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
    .cards-grid.two-col { grid-template-columns: repeat(2, minmax(0, 1fr)); }

    .subcard {
      border: 1px solid #D5E1F0;
      border-radius: 6px;
      padding: 8px;
      background: #FFF;
      break-inside: avoid;
    }
    .subcard-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      padding-bottom: 4px;
      border-bottom: 1px solid #E5EDF7;
      font-size: 11.5px;
    }
    .dims-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 4px;
      margin-bottom: 6px;
    }
    .dim-box {
      background: #F8FAFD;
      border: 1px solid #DCE6F3;
      border-radius: 4px;
      padding: 4px;
      text-align: center;
    }
    .dim-lbl { display: block; font-size: 9px; color: #64748B; }
    .dim-val { display: block; font-size: 11px; font-weight: 700; }

    .meta-line, .note-line { font-size: 10.5px; color: #475569; margin-bottom: 4px; }
    .files-box { margin-top: 4px; padding-top: 4px; border-top: 1px dashed #CFDDF0; }
    .file-row { font-size: 10px; color: #1D4ED8; margin-bottom: 2px; }

    .photo-grid { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .photo-card {
      border: 1px solid #CFDDF0;
      border-radius: 4px;
      overflow: hidden;
      background: #FFF;
    }
    .photo-card img { display: block; height: 110px; width: auto; max-width: 100%; }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td {
      border: 1px solid #D5E1F0;
      padding: 5px 6px;
      text-align: right;
      vertical-align: middle;
    }
    th { background: #EAF2FE; color: #1E3A8A; font-weight: 700; }
    tbody tr.alt-row { background: #F8FAFD; }
    tbody tr.group-row { background: #EEF4FF; color: #1E3A8A; }
    td.size-cell { font-weight: 800; color: #1E3A8A; background: #F8FAFD; }
    tfoot td {
      background: #F1F5FC;
      font-weight: 800;
      border-top: 1.5px solid #B7CBE8;
    }

    .num { text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .num-ok { color: #0F9D58; font-weight: 700; }
    .num-wn { color: #B55B00; font-weight: 700; }
    .num-bad { color: #C81E1E; font-weight: 700; }
    .num-primary { color: #1D4ED8; font-weight: 700; }
    .zero { color: #94A3B8; }
    .sub { color: #64748B; font-size: 9.5px; font-weight: 400; }

    .pill { padding: 2px 8px; border-radius: 999px; font-size: 9.5px; font-weight: 700; }
    .pill-ok { background: #E2F3EB; color: #0F9D58; }
    .pill-bad { background: #F8E4E4; color: #9F1D25; }
    .pill-muted { background: #F1F5F9; color: #475569; border: 1px solid #CBD5E1; }

    .done-banner {
      margin-top: 8px;
      padding: 6px 10px;
      background: #EBF7F1;
      border: 1px solid #B7E4CE;
      border-radius: 5px;
      color: #0B6B3B;
      font-weight: 700;
      text-align: center;
    }
    .empty-box {
      padding: 20px;
      text-align: center;
      color: #64748B;
      border: 1px dashed #CBD5E1;
      border-radius: 6px;
    }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-top">
      <h1 class="header-title">تقرير مرحلة: ${esc(stepLabel)}</h1>
      ${step ? `<span class="pill ${step.status === OrderStepStatus.DONE ? 'pill-ok' : 'pill-muted'}">${esc(STEP_STATUS_AR[step.status])}</span>` : ''}
    </div>
    <div class="info-grid">
      <div class="info-box"><span class="info-lbl">الموديل</span><span class="info-val">${esc(order.title?.trim() || 'بدون عنوان')}</span></div>
      <div class="info-box"><span class="info-lbl">رقم الطلب</span><span class="info-val">${esc(modelCode)}</span></div>
      <div class="info-box"><span class="info-lbl">الزبون</span><span class="info-val">${esc(order.customer.name)}</span></div>
      <div class="info-box"><span class="info-lbl">الموسم</span><span class="info-val">${esc(order.season?.trim() || '—')}</span></div>
    </div>
  </header>
  ${filtersBarHtml}
  ${stepNoteHtml}
  ${holdsHtml}
  ${bodyHtml}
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
      await page.emulateMediaType('print');
      await page.setContent(html, { waitUntil: 'load' });
      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: `
          <div style="width:100%;padding:0 10mm;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-size:8px;color:#64748B;display:flex;justify-content:space-between;" dir="rtl">
            <span>${esc(stepLabel)} · طلب #${esc(order.orderNumber)}</span>
            <span>تصدير: ${esc(exportTimestamp)}</span>
            <span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span>
          </div>`,
        margin: { top: '10mm', bottom: '12mm', left: '10mm', right: '10mm' },
      });

      const fileBaseName = this.toSafeFileName(
        `${order.title || order.orderNumber} - ${stepLabel}`,
      );

      return { buffer: Buffer.from(pdfBytes), fileBaseName };
    } finally {
      await browser.close();
    }
  }
}
