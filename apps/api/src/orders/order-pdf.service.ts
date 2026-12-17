import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AccessoryPrepSourcePool,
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
  IRONING: 'كوي و امبلاج',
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

interface StepProgress {
  done: number;
  remaining: number;
  total: number;
  unit?: string;
  extra?: string;
}

interface PairCard {
  html: string;
  fullWidth?: boolean;
}

type LayoutBlock =
  | { kind: 'compact'; html: string }
  | { kind: 'half'; html: string }
  | { kind: 'full'; html: string };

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

function isMeterUnit(unit?: string | null): boolean {
  const u = (unit ?? '').trim().toLowerCase();
  return (
    u === 'متر' || u === 'م' || u === 'm' || u === 'meter' || u === 'meters'
  );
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

function renderInlineProgress(progress: StepProgress): string {
  const pct =
    progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;
  const isOk = progress.remaining === 0 && progress.total > 0;
  const isTask = !progress.unit && progress.total === 1;

  const summaryText = isTask
    ? progress.extra || ''
    : `${progress.done}/${progress.total} (متبقي ${progress.remaining})${progress.extra ? ` · ${progress.extra}` : ''}`;

  return `
    <span class="head-progress">
      ${summaryText ? `<span class="hp-text">${esc(summaryText)}</span>` : ''}
      <span class="hp-bar"><span class="hp-fill ${isOk ? 'fill-ok' : ''}" style="width:${pct}%"></span></span>
      <span class="hp-pct ${isOk ? 'num-ok' : ''}">${pct}%</span>
    </span>`;
}

function renderPairGrid(cards: PairCard[]): string {
  const out: string[] = [];
  let pending: PairCard[] = [];

  const flush = () => {
    if (pending.length === 0) return;
    if (pending.length === 1) {
      out.push(`<div class="single-row">${pending[0].html}</div>`);
    } else {
      out.push(
        `<div class="pair-grid"><div class="pair-cell">${pending[0].html}</div><div class="pair-cell">${pending[1].html}</div></div>`,
      );
    }
    pending = [];
  };

  for (const card of cards) {
    if (card.fullWidth) {
      flush();
      out.push(`<div class="single-row">${card.html}</div>`);
    } else {
      pending.push(card);
      if (pending.length === 2) flush();
    }
  }
  flush();

  return out.join('');
}

function packSectionBlocks(blocks: LayoutBlock[]): string {
  const out: string[] = [];
  let compactBuf: string[] = [];
  let halfBuf: string[] = [];

  const flushCompact = () => {
    if (compactBuf.length === 0) return;
    const cols = Math.min(4, compactBuf.length);
    out.push(
      `<div class="compact-grid compact-cols-${cols}">${compactBuf.join('')}</div>`,
    );
    compactBuf = [];
  };

  const flushHalf = () => {
    if (halfBuf.length === 0) return;
    if (halfBuf.length === 1) {
      out.push(`<div class="single-section">${halfBuf[0]}</div>`);
    } else {
      out.push(
        `<div class="pair-grid pair-sections"><div class="pair-cell">${halfBuf[0]}</div><div class="pair-cell">${halfBuf[1]}</div></div>`,
      );
    }
    halfBuf = [];
  };

  for (const block of blocks) {
    if (block.kind === 'compact') {
      flushHalf();
      compactBuf.push(block.html);
    } else if (block.kind === 'half') {
      flushCompact();
      halfBuf.push(block.html);
      if (halfBuf.length === 2) flushHalf();
    } else {
      flushCompact();
      flushHalf();
      out.push(block.html);
    }
  }

  flushCompact();
  flushHalf();
  return out.join('');
}

function colorRowClasses<T extends { color: string }>(rows: T[]): string[] {
  let lastColor = '';
  let groupIdx = -1;
  return rows.map((r) => {
    const key = r.color.trim().toLowerCase();
    if (key !== lastColor) {
      lastColor = key;
      groupIdx += 1;
    }
    return groupIdx % 2 === 0 ? ' class="color-group-alt"' : '';
  });
}

function renderProductionMatrix<
  T extends { color: string; size: string; orderedQty: number },
>(
  rows: T[],
  pick: (row: T) => { done: number; bad?: number; badTag?: string },
): { html: string; colorCount: number; usedMatrix: boolean } {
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
  if (sizes.length === 0 || sizes.length > 8) {
    return { html: '', colorCount: byColor.size, usedMatrix: false };
  }

  const colDone = new Map<string, number>();
  const colOrd = new Map<string, number>();
  for (const sz of sizes) {
    colDone.set(sz, 0);
    colOrd.set(sz, 0);
  }

  let grandDone = 0;
  let grandOrd = 0;

  const bodyRows = [...byColor.values()]
    .map((group, groupIdx) => {
      const rowClass = groupIdx % 2 === 0 ? ' class="color-group-alt"' : '';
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
          if (!c || c.ord === 0)
            return '<td class="num"><span class="zero">·</span></td>';
          const badHtml =
            c.bad > 0
              ? `<span class="bad-tag">${esc(c.badTag)}${c.bad}</span>`
              : '';
          if (c.done >= c.ord) {
            return `<td class="num"><span class="num-ok">${c.done}</span>${badHtml}</td>`;
          }
          if (c.done > 0) {
            return `<td class="num"><span class="num-wn">${c.done}</span><span class="sub-ord">/${c.ord}</span>${badHtml}</td>`;
          }
          return `<td class="num"><span class="zero">0/${c.ord}</span>${badHtml}</td>`;
        })
        .join('');

      const totalClass =
        rowDone >= rowOrd && rowOrd > 0
          ? 'num-ok'
          : rowDone > 0
            ? 'num-wn'
            : 'zero';
      const totalText =
        rowDone >= rowOrd && rowOrd > 0
          ? `${rowDone}`
          : `${rowDone}<span class="sub-ord">/${rowOrd}</span>`;
      const rowBadHtml =
        rowBad > 0
          ? `<span class="bad-tag">${esc(rowBadTag)}${rowBad}</span>`
          : '';

      return `<tr${rowClass}>
        <td class="color-cell"><b>${esc(colorLabel)}</b></td>
        ${cells}
        <td class="num"><span class="${totalClass}">${totalText}</span>${rowBadHtml}</td>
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

  const html = `<table class="grouped-table compact-table">
    <thead>
      <tr>
        <th>اللون</th>
        ${sizes.map((sz) => `<th class="num">${esc(sz)}</th>`).join('')}
        <th class="num">مجموع</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
    <tfoot>
      <tr>
        <td>الإجمالي</td>
        ${footCells}
        <td class="num">${grandDone >= grandOrd ? grandDone : `${grandDone}/${grandOrd}`}</td>
      </tr>
    </tfoot>
  </table>`;

  return { html, colorCount: byColor.size, usedMatrix: true };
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
        sourceOrder: {
          select: { id: true, orderNumber: true, title: true },
        },
        steps: { orderBy: { sortOrder: 'asc' } },
        patterns: {
          where: { deletedAt: null },
          orderBy: { versionNum: 'desc' },
        },
        samples: {
          where: { deletedAt: null },
          include: {
            createdBy: { select: { fullName: true } },
          },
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

    let repeatBannerHtml = '';
    if (order.sourceOrder?.orderNumber) {
      const computedRepeatCount = await this.prisma.order.count({
        where: {
          sourceOrderId: order.sourceOrder.id,
          deletedAt: null,
          createdAt: { lte: order.createdAt },
        },
      });

      const label = `موديل مكرر للمرة ${computedRepeatCount} عن الموديل رقم ${order.sourceOrder.orderNumber}`;
      repeatBannerHtml = `<div class="repeat-banner">
        <span>🔁 <b>${esc(label)}</b>${order.repeatNote ? ` — <span class="repeat-note">${esc(order.repeatNote)}</span>` : ''}</span>
      </div>`;
    }

    const [materials, prepRecords, prepBatches] = await Promise.all([
      this.prisma.orderMaterial.findMany({
        where: { orderId, deletedAt: null },
        include: {
          material: {
            select: {
              id: true,
              name: true,
              unit: true,
              rolls: true,
              variants: {
                where: { deletedAt: null },
                select: {
                  id: true,
                  color: true,
                  rolls: true,
                  rollsCount: true,
                },
              },
            },
          },
          customAttachment: { select: { key: true } },
          breakdowns: {
            include: { attachment: { select: { key: true } } },
          },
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
        include: {
          workshop: { select: { name: true } },
          orderMaterial: {
            select: {
              customName: true,
              unit: true,
              material: { select: { name: true } },
            },
          },
          receipts: {
            select: { readyQty: true, needsFixQty: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const fabrics = materials.filter((m) => m.kind === 'FABRIC');
    const allAccessories = materials.filter(
      (m) => m.kind === 'ACCESSORY' || m.kind === 'ACCESSORY_ASSEMBLY',
    );

    const orderFabricColors = new Set(
      fabrics
        .flatMap((f) =>
          f.breakdowns.map((b) => (b.color ?? '').trim().toLowerCase()),
        )
        .filter(Boolean),
    );

    const accessories = allAccessories
      .map((a) => {
        const relatedBreakdowns = (a.breakdowns ?? []).filter((b) => {
          const linked = b.clothColors?.length
            ? b.clothColors
            : b.clothColor
              ? [b.clothColor]
              : [];
          return linked.some((c) =>
            orderFabricColors.has((c ?? '').trim().toLowerCase()),
          );
        });
        return { ...a, breakdowns: relatedBreakdowns };
      })
      .filter((a) => a.breakdowns.length > 0);

    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const prepKey = (
      orderMaterialId: string,
      accessoryColor: string,
      clothColor?: string | null,
    ) =>
      `${orderMaterialId}\0${accessoryColor.trim().toLowerCase()}\0${(clothColor ?? '').trim().toLowerCase()}`;

    const piecesByClothColor = new Map<string, number>();
    for (const f of fabrics) {
      for (const b of f.breakdowns) {
        const key = b.color.trim().toLowerCase();
        piecesByClothColor.set(
          key,
          (piecesByClothColor.get(key) ?? 0) + Number(b.quantity || 0),
        );
      }
    }

    type PdfPrepSeed = {
      key: string;
      accessoryName: string;
      unit: string;
      qtyPerPiece: number | null;
      accessoryColor: string;
      clothColor: string | null;
      neededQty: number;
      note: string | null;
    };

    const prepSeedMap = new Map<string, PdfPrepSeed>();
    for (const om of allAccessories) {
      const accessoryName = om.material?.name ?? om.customName ?? 'إكسسوار';

      if (om.breakdowns.length === 0) {
        const accColor = om.customColor?.trim() || 'افتراضي';
        const k = prepKey(om.id, accColor, '');
        prepSeedMap.set(k, {
          key: k,
          accessoryName,
          unit: om.unit,
          qtyPerPiece: null,
          accessoryColor: accColor,
          clothColor: null,
          neededQty: round3(Number(om.quantity || 0)),
          note: om.note?.trim() || null,
        });
        continue;
      }

      for (const b of om.breakdowns) {
        const accColor = b.color.trim();
        const perPiece = b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null;
        const linkedClothColors = b.clothColors?.length
          ? b.clothColors
          : b.clothColor
            ? [b.clothColor]
            : [];

        if (linkedClothColors.length > 0) {
          for (const cc of linkedClothColors) {
            const cleanCloth = cc.trim();
            if (!cleanCloth) continue;
            const k = prepKey(om.id, accColor, cleanCloth);
            const clothPieces =
              piecesByClothColor.get(cleanCloth.toLowerCase()) ?? 0;
            const needed =
              perPiece != null
                ? round3(clothPieces * perPiece)
                : round3(Number(b.quantity || 0) / linkedClothColors.length);

            const prev = prepSeedMap.get(k);
            if (prev) {
              prev.neededQty = round3(prev.neededQty + needed);
            } else {
              prepSeedMap.set(k, {
                key: k,
                accessoryName,
                unit: om.unit,
                qtyPerPiece: perPiece,
                accessoryColor: accColor,
                clothColor: cleanCloth,
                neededQty: needed,
                note: om.note?.trim() || null,
              });
            }
          }
        } else {
          const k = prepKey(om.id, accColor, '');
          const needed = round3(Number(b.quantity || 0));
          const prev = prepSeedMap.get(k);
          if (prev) {
            prev.neededQty = round3(prev.neededQty + needed);
          } else {
            prepSeedMap.set(k, {
              key: k,
              accessoryName,
              unit: om.unit,
              qtyPerPiece: perPiece,
              accessoryColor: accColor,
              clothColor: null,
              neededQty: needed,
              note: om.note?.trim() || null,
            });
          }
        }
      }
    }

    const prepRecordsByKey = new Map<string, typeof prepRecords>();
    for (const r of prepRecords) {
      const k = prepKey(r.orderMaterialId, r.accessoryColor, r.clothColor);
      const list = prepRecordsByKey.get(k) ?? [];
      list.push(r);
      prepRecordsByKey.set(k, list);
    }

    const prepBatchesByKey = new Map<string, typeof prepBatches>();
    for (const b of prepBatches) {
      const k = prepKey(b.orderMaterialId, b.accessoryColor, b.clothColor);
      const list = prepBatchesByKey.get(k) ?? [];
      list.push(b);
      prepBatchesByKey.set(k, list);
    }

    const prepItems = [...prepSeedMap.values()].map((seed) => {
      const itemRecords = prepRecordsByKey.get(seed.key) ?? [];
      const itemBatches = prepBatchesByKey.get(seed.key) ?? [];

      let directFromNotSent = 0;
      let directFromNeedsFix = 0;
      for (const r of itemRecords) {
        const q = Number(r.quantity || 0);
        if (r.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
          directFromNeedsFix += q;
        } else {
          directFromNotSent += q;
        }
      }

      let sentFromNotSent = 0;
      let sentFromNeedsFix = 0;
      let recReady = 0;
      let recNeedsFix = 0;
      for (const b of itemBatches) {
        const sQty = Number(b.sentQty || 0);
        if (b.sourcePool === AccessoryPrepSourcePool.NEEDS_FIX) {
          sentFromNeedsFix += sQty;
        } else {
          sentFromNotSent += sQty;
        }
        for (const r of b.receipts) {
          recReady += Number(r.readyQty || 0);
          recNeedsFix += Number(r.needsFixQty || 0);
        }
      }

      const rawReady = directFromNotSent + directFromNeedsFix + recReady;
      const rawInPrep = Math.max(
        0,
        sentFromNotSent + sentFromNeedsFix - (recReady + recNeedsFix),
      );
      const rawNeedsFix = Math.max(
        0,
        recNeedsFix - sentFromNeedsFix - directFromNeedsFix,
      );
      const rawNotSent = Math.max(
        0,
        seed.neededQty - directFromNotSent - sentFromNotSent,
      );

      // Convert meter-based accessories into piece quantities
      const meterDivisor =
        isMeterUnit(seed.unit) &&
        seed.qtyPerPiece != null &&
        seed.qtyPerPiece > 0
          ? seed.qtyPerPiece
          : 1;

      const processes = [
        ...new Set([
          ...itemBatches.map((b) => b.processName.trim()).filter(Boolean),
          ...itemRecords.map((r) => r.processName.trim()).filter(Boolean),
        ]),
      ];

      return {
        ...seed,
        neededQty: round3(seed.neededQty / meterDivisor),
        notSentQty: round3(rawNotSent / meterDivisor),
        inPrepQty: round3(rawInPrep / meterDivisor),
        readyQty: round3(rawReady / meterDivisor),
        needsFixQty: round3(rawNeedsFix / meterDivisor),
        processes,
      };
    });

    const hasAccessoryPrepActivity =
      prepRecords.length > 0 || prepBatches.length > 0;

    const prepTotals = {
      neededQty: round3(prepItems.reduce((s, i) => s + i.neededQty, 0)),
      notSentQty: round3(prepItems.reduce((s, i) => s + i.notSentQty, 0)),
      inPrepQty: round3(prepItems.reduce((s, i) => s + i.inPrepQty, 0)),
      readyQty: round3(prepItems.reduce((s, i) => s + i.readyQty, 0)),
      needsFixQty: round3(prepItems.reduce((s, i) => s + i.needsFixQty, 0)),
    };

    const formatRollUnit = (unit?: string | null): string => {
      const u = (unit ?? '').trim().toLowerCase();
      if (u === 'كغ' || u === 'كيلو' || u === 'kg') return 'كيلو';
      if (isMeterUnit(u)) return 'متر';
      return (unit ?? '').trim();
    };

    const getVariantRollsDisplay = (
      matVariants:
        | Array<{
            id: string;
            color: string;
            rolls: unknown;
            rollsCount: unknown;
            meters?: unknown;
            weight?: unknown;
          }>
        | undefined,
      color: string,
      variantId?: string | null,
      unit?: string | null,
    ): string => {
      if (!matVariants?.length) return '—';
      const matched =
        (variantId ? matVariants.find((v) => v.id === variantId) : null) ??
        matVariants.find(
          (v) => v.color.trim().toLowerCase() === color.trim().toLowerCase(),
        );
      if (!matched) return '—';

      const unitLabel = formatRollUnit(unit);
      const unitSuffix = unitLabel ? ` ${unitLabel}` : '';
      const originalRolls = Array.isArray(matched.rolls)
        ? matched.rolls
            .map((r) => round3(Number(r)))
            .filter((r) => Number.isFinite(r) && r > 0)
        : [];

      const rollsCount =
        matched.rollsCount != null &&
        Number.isFinite(Number(matched.rollsCount))
          ? Math.max(0, round3(Number(matched.rollsCount)))
          : originalRolls.length > 0
            ? originalRolls.length
            : null;

      if (originalRolls.length > 0) {
        const rollsList = originalRolls
          .map((r) => `${fmtNum(r)}${unitSuffix}`)
          .join(' + ');
        if (rollsCount != null && rollsCount !== originalRolls.length) {
          return `${fmtNum(rollsCount)} رول (${rollsList})`;
        }
        return `${rollsList} (${originalRolls.length})`;
      }

      if (matched.weight != null && Number(matched.weight) > 0) {
        return `${fmtNum(matched.weight)} كيلو`;
      }
      if (matched.meters != null && Number(matched.meters) > 0) {
        return `${fmtNum(matched.meters)} متر`;
      }
      if (rollsCount != null) {
        return `${fmtNum(rollsCount)} رول`;
      }

      return '—';
    };

    const [patternAttachments, sampleLinks] = await Promise.all([
      order.patterns.length
        ? this.prisma.patternAttachment.findMany({
            where: { patternId: { in: order.patterns.map((p) => p.id) } },
            include: { attachment: true },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
      order.samples.length
        ? this.prisma.sampleAttachment.findMany({
            where: { sampleId: { in: order.samples.map((s) => s.id) } },
            include: { attachment: true },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    const patternFilesByPatternId = new Map<
      string,
      Array<{ fileName: string; note: string | null }>
    >();
    for (const row of patternAttachments) {
      const fileName =
        row.attachment?.key?.split('/').pop() || row.attachmentId;
      const lower = fileName.toLowerCase();
      if (lower.endsWith('.plt') || lower.endsWith('.zip')) {
        const list = patternFilesByPatternId.get(row.patternId) ?? [];
        list.push({ fileName, note: row.note?.trim() || null });
        patternFilesByPatternId.set(row.patternId, list);
      }
    }

    const allKeys = new Set<string>();
    for (const l of patternAttachments)
      if (l.attachment?.key) allKeys.add(l.attachment.key);
    for (const l of sampleLinks)
      if (l.attachment?.key) allKeys.add(l.attachment.key);
    for (const m of materials) {
      if (m.customAttachment?.key) allKeys.add(m.customAttachment.key);
      for (const b of m.breakdowns) {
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
    for (const l of patternAttachments) {
      const fileName =
        l.attachment?.key?.split('/').pop() || l.attachmentId || '';
      const lower = fileName.toLowerCase();
      if (lower.endsWith('.plt') || lower.endsWith('.zip')) continue;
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

    const materialFirstPhotoMap = new Map<string, string>();
    for (const m of materials) {
      let firstUri: string | undefined;
      for (const b of m.breakdowns) {
        if (b.attachment?.key) {
          const uri = uriByKey.get(b.attachment.key);
          if (uri) {
            firstUri = uri;
            break;
          }
        }
      }
      if (!firstUri && m.customAttachment?.key) {
        firstUri = uriByKey.get(m.customAttachment.key);
      }
      if (firstUri) materialFirstPhotoMap.set(m.id, firstUri);
    }

    const modelCode = order.orderNumber.trim().replace(/^ORD-/i, 'O-');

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
        remainingToIron: Math.max(0, l.orderedQty - ironedQty),
        fittedQty,
        remainingToFit: Math.max(0, l.orderedQty - fittedQty),
        qcPassed,
        qcRejected,
        remainingForQc: Math.max(0, l.orderedQty - qcPassed),
        deliveredQty,
        remainingToDeliver: Math.max(0, l.orderedQty - deliveredQty),
        returnedQty,
        openHoldQty,
      };
    });

    const lineRowCls = colorRowClasses(lineStats);

    const totalOrdered = lineStats.reduce((s, l) => s + l.orderedQty, 0);
    const totalCut = lineStats.reduce((s, l) => s + l.cutQty, 0);
    const totalWorkshopSent = allBatches.reduce((s, b) => s + b.sentQty, 0);
    const totalWorkshopRec = allBatches.reduce(
      (s, b) => s + b.receipts.reduce((x, r) => x + r.quantity, 0),
      0,
    );
    const totalIroned = lineStats.reduce((s, l) => s + l.ironedQty, 0);
    const totalFitted = lineStats.reduce((s, l) => s + l.fittedQty, 0);
    const totalQcPassed = lineStats.reduce((s, l) => s + l.qcPassed, 0);
    const totalQcRejected = lineStats.reduce((s, l) => s + l.qcRejected, 0);
    const totalDelivered = lineStats.reduce((s, l) => s + l.deliveredQty, 0);
    const totalReturned = lineStats.reduce((s, l) => s + l.returnedQty, 0);
    const totalOpenHold = lineStats.reduce((s, l) => s + l.openHoldQty, 0);

    const lineMap = new Map(lineStats.map((l) => [l.id, l]));

    const getStepProgress = (
      stepType: OrderStepType,
      status: OrderStepStatus,
    ): StepProgress | null => {
      if (
        status === OrderStepStatus.SKIPPED ||
        status === OrderStepStatus.NOT_STARTED
      ) {
        return null;
      }
      const taskDone = status === OrderStepStatus.DONE ? 1 : 0;

      switch (stepType) {
        case OrderStepType.PATTERN:
          return {
            done: taskDone,
            remaining: 1 - taskDone,
            total: 1,
            extra: `${order.patterns.length} نسخة`,
          };
        case OrderStepType.SAMPLE: {
          const approved = order.samples.filter(
            (s) => s.status === 'APPROVED',
          ).length;
          return {
            done: taskDone,
            remaining: 1 - taskDone,
            total: 1,
            extra: `${order.samples.length} محاولة (${approved} مقبولة)`,
          };
        }
        case OrderStepType.CLOTH:
          return {
            done: taskDone,
            remaining: 1 - taskDone,
            total: 1,
            extra: `${fabrics.length} صنف`,
          };
        case OrderStepType.ACCESSORIES:
          return {
            done: taskDone,
            remaining: 1 - taskDone,
            total: 1,
            extra: hasAccessoryPrepActivity
              ? `${accessories.length} صنف · جاهز ${prepTotals.readyQty}/${prepTotals.neededQty}`
              : `${accessories.length} صنف`,
          };
        case OrderStepType.CUTTING:
          return {
            done: totalCut,
            remaining: Math.max(0, totalOrdered - totalCut),
            total: totalOrdered,
            unit: 'قطعة',
          };
        case OrderStepType.WORKSHOP: {
          const target = Math.max(totalOrdered, totalWorkshopSent);
          return {
            done: totalWorkshopRec,
            remaining: Math.max(0, target - totalWorkshopRec),
            total: target,
            unit: 'قطعة',
            extra: `مرسل ${totalWorkshopSent}`,
          };
        }
        case OrderStepType.IRONING:
          return {
            done: totalIroned,
            remaining: Math.max(0, totalOrdered - totalIroned),
            total: totalOrdered,
            unit: 'قطعة',
          };
        case OrderStepType.ACCESSORY_FITTING:
          return {
            done: totalFitted,
            remaining: Math.max(0, totalOrdered - totalFitted),
            total: totalOrdered,
            unit: 'قطعة',
          };
        case OrderStepType.FINAL_CHECK:
          return {
            done: totalQcPassed,
            remaining: Math.max(0, totalOrdered - totalQcPassed),
            total: totalOrdered,
            unit: 'قطعة',
            extra: totalQcRejected > 0 ? `مرفوض ${totalQcRejected}` : undefined,
          };
        case OrderStepType.DELIVERY:
          return {
            done: totalDelivered,
            remaining: Math.max(0, totalOrdered - totalDelivered),
            total: totalOrdered,
            unit: 'قطعة',
            extra: totalReturned > 0 ? `مرتجع ${totalReturned}` : undefined,
          };
      }
    };

    const holdsHtml =
      order.holds.length > 0
        ? `<section class="section hold-section">
            <div class="section-head">
              <h2>المعلقات والتعديلات المفتوحة (${order.holds.length})</h2>
              <span class="pill pill-bad">${totalOpenHold} قطعة معلقة</span>
            </div>
            <div class="section-body">
              <table class="compact-table">
                <thead>
                  <tr>
                    <th>اللون · المقاس</th>
                    <th class="num">الكمية</th>
                    <th>من ← إلى</th>
                    <th>ملاحظة التعديل</th>
                  </tr>
                </thead>
                <tbody>
                  ${order.holds
                    .map(
                      (h) => `<tr>
                        <td class="single-cell"><b>${esc(h.orderLine.color)}</b> · ${esc(h.orderLine.size)}</td>
                        <td class="num"><b>${h.quantity}</b></td>
                        <td class="single-cell">${h.fromStage ? esc(STEP_LABELS[h.fromStage]) : '—'} ← ${esc(STEP_LABELS[h.stage])}</td>
                        <td class="single-cell">${esc(h.reason)}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>`
        : '';

    const stepBlocks: LayoutBlock[] = order.steps.map((step, idx) => {
      const stageHolds = order.holds.filter((h) => h.stage === step.type);
      const hasNoteOrHolds =
        Boolean(step.note?.trim()) || stageHolds.length > 0;

      let body = '';
      let emptyMessage: string | null = null;
      let preferHalf = false;

      if (step.status === OrderStepStatus.SKIPPED) {
        emptyMessage = 'متجاوزة';
      } else if (step.type === OrderStepType.PATTERN) {
        if (order.patterns.length === 0) {
          emptyMessage = 'لا توجد نسخ باترون';
        } else {
          preferHalf = order.patterns.length === 1;
          const patternCards: PairCard[] = order.patterns.map((p) => {
            const filesHtml = (patternFilesByPatternId.get(p.id) ?? [])
              .map(
                (f) =>
                  `<div class="file-line">📎 <b>${esc(f.fileName)}</b>${
                    f.note
                      ? ` — <span class="note-inline">${esc(f.note)}</span>`
                      : ''
                  }</div>`,
              )
              .join('');
            const imgs = patternPhotoMap.get(p.id) ?? [];

            return {
              fullWidth: order.patterns.length === 1,
              html: `<div class="subcard">
                <div class="subcard-head">
                  <strong>نسخة #${p.versionNum}</strong>
                  <span class="subcard-meta">${esc(p.designerName || '—')} · ${fmtDate(p.receivedAt, true)}</span>
                </div>
                ${
                  p.stepDate || p.spreadingLocation || p.spreadingDate
                    ? `<div class="meta-inline">
                        ${p.stepDate ? `<span><b>التاريخ:</b> ${fmtDate(p.stepDate)}</span>` : ''}
                        ${p.spreadingLocation ? `<span><b>المد:</b> ${esc(p.spreadingLocation)}</span>` : ''}
                        ${p.spreadingDate ? `<span><b>تاريخ المد:</b> ${fmtDate(p.spreadingDate)}</span>` : ''}
                      </div>`
                    : ''
                }
                ${p.note ? `<div class="note-line"><b>ملاحظة:</b> ${esc(p.note)}</div>` : ''}
                ${filesHtml ? `<div class="files-block">${filesHtml}</div>` : ''}
                ${photoGridHtml(imgs)}
              </div>`,
            };
          });
          body = renderPairGrid(patternCards);
        }
      } else if (step.type === OrderStepType.SAMPLE) {
        if (order.samples.length === 0) {
          emptyMessage = 'لا توجد محاولات مساطر';
        } else {
          preferHalf = order.samples.length <= 2;
          const sampleCards: PairCard[] = order.samples.map((s) => {
            const imgs = samplePhotoMap.get(s.id) ?? [];
            const sampleWorker =
              s.performedBy?.trim() || s.createdBy?.fullName?.trim() || '';
            const sampleWhen = fmtDate(s.sampleDate ?? s.createdAt);

            return {
              fullWidth: order.samples.length === 1,
              html: `<div class="subcard">
                <div class="subcard-head">
                  <strong>محاولة #${s.attemptNum} — ${esc(SAMPLE_STATUS_AR[s.status] ?? s.status)}</strong>
                  <span class="subcard-meta">${sampleWorker ? `${esc(sampleWorker)} · ` : ''}${sampleWhen}</span>
                </div>
                ${s.note ? `<div class="note-line"><b>الفحص:</b> ${esc(s.note)}</div>` : ''}
                ${s.decisionNote ? `<div class="note-line"><b>الزبون:</b> ${esc(s.decisionNote)}</div>` : ''}
                ${photoGridHtml(imgs)}
              </div>`,
            };
          });
          body = renderPairGrid(sampleCards);
        }
      } else if (step.type === OrderStepType.CLOTH) {
        if (fabrics.length === 0) {
          emptyMessage = 'لا توجد أقمشة';
        } else {
          const fabricCards: Array<PairCard & { sizeCount: number }> =
            fabrics.map((f) => {
              const totalBd = f.breakdowns.reduce(
                (sum, b) => sum + Number(b.quantity || 0),
                0,
              );
              const heroUri = materialFirstPhotoMap.get(f.id);

              const matRolls = Array.isArray(f.material?.rolls)
                ? (f.material.rolls as unknown[])
                    .map((r) => round3(Number(r)))
                    .filter((r) => Number.isFinite(r) && r > 0)
                : [];
              const fabricUnit = f.material?.unit ?? f.unit;
              const rollUnitLabel = formatRollUnit(fabricUnit);
              const rollUnitSuffix = rollUnitLabel ? ` ${rollUnitLabel}` : '';
              const hasVariantRolls = (f.material?.variants ?? []).some(
                (v) => Array.isArray(v.rolls) && v.rolls.length > 0,
              );
              const matRollsHeader =
                !hasVariantRolls && matRolls.length > 0
                  ? ` · رولات: ${matRolls.map((r) => `${fmtNum(r)}${rollUnitSuffix}`).join(' + ')} (${matRolls.length})`
                  : '';

              const groupedByColor = new Map<string, typeof f.breakdowns>();
              const sizeSet = new Set<string>();
              for (const b of f.breakdowns) {
                const key = (b.color ?? '').trim().toLowerCase();
                const list = groupedByColor.get(key) ?? [];
                list.push(b);
                groupedByColor.set(key, list);
                sizeSet.add((b.size ?? '').trim() || '—');
              }

              const sizes = sortSizes([...sizeSet]);
              const useMatrix = sizes.length > 0 && sizes.length <= 10;

              let tableHtml = '';
              if (f.breakdowns.length > 0) {
                if (useMatrix) {
                  const colTotals = new Map<string, number>();
                  for (const sz of sizes) colTotals.set(sz, 0);

                  const matrixRows = [...groupedByColor.values()]
                    .map((group, groupIdx) => {
                      const rowClass =
                        groupIdx % 2 === 0 ? ' class="color-group-alt"' : '';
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

                      const rollsText = getVariantRollsDisplay(
                        f.material?.variants,
                        first.color,
                        first.materialVariantId,
                        fabricUnit,
                      );

                      return `<tr${rowClass}>
                        <td class="color-cell"><b>${esc(first.color)}</b></td>
                        ${sizes
                          .map((sz) => {
                            const v = bySize.get(sz) ?? 0;
                            return `<td class="num">${v > 0 ? fmtNum(v) : '<span class="zero">·</span>'}</td>`;
                          })
                          .join('')}
                        <td class="num"><b>${fmtNum(rowSum)}</b></td>
                        <td class="num rolls-cell">${esc(rollsText)}</td>
                      </tr>`;
                    })
                    .join('');

                  tableHtml = `<table class="grouped-table compact-table">
                    <thead>
                      <tr>
                        <th>اللون</th>
                        ${sizes.map((sz) => `<th class="num">${esc(sz)}</th>`).join('')}
                        <th class="num">مجموع</th>
                        <th class="num">رول</th>
                      </tr>
                    </thead>
                    <tbody>${matrixRows}</tbody>
                    <tfoot>
                      <tr>
                        <td>المجموع</td>
                        ${sizes.map((sz) => `<td class="num">${fmtNum(colTotals.get(sz) ?? 0)}</td>`).join('')}
                        <td class="num">${fmtNum(totalBd)}</td>
                        <td class="num">—</td>
                      </tr>
                    </tfoot>
                  </table>`;
                } else {
                  const rowsHtml = [...groupedByColor.values()]
                    .map((group, groupIdx) => {
                      const rowClass =
                        groupIdx % 2 === 0 ? ' class="color-group-alt"' : '';
                      const first = group[0];
                      const rollsText = getVariantRollsDisplay(
                        f.material?.variants,
                        first.color,
                        first.materialVariantId,
                        fabricUnit,
                      );

                      return group
                        .map(
                          (b, rIdx) => `<tr${rowClass}>
                            <td class="color-cell">${esc(b.color)}</td>
                            <td class="num">${esc(b.size || '—')}</td>
                            <td class="num"><b>${fmtNum(b.quantity)}</b></td>
                            ${
                              rIdx === 0
                                ? `<td class="num rolls-cell" rowspan="${group.length}">${esc(rollsText)}</td>`
                                : ''
                            }
                          </tr>`,
                        )
                        .join('');
                    })
                    .join('');

                  tableHtml = `<table class="grouped-table compact-table">
                    <thead>
                      <tr>
                        <th>اللون</th>
                        <th class="num">مقاس</th>
                        <th class="num">كمية</th>
                        <th class="num">رول</th>
                      </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                    <tfoot>
                      <tr>
                        <td colspan="2">المجموع</td>
                        <td class="num">${fmtNum(totalBd)}</td>
                        <td class="num">—</td>
                      </tr>
                    </tfoot>
                  </table>`;
                }
              }

              return {
                sizeCount: sizes.length,
                fullWidth: fabrics.length === 1 || sizes.length > 7,
                html: `<div class="subcard">
                  <div class="acc-head">
                    ${heroUri ? `<div class="acc-thumb"><img src="${heroUri}" alt="" /></div>` : ''}
                    <div class="acc-head-text">
                      <div class="subcard-head" style="margin-bottom:0;">
                        <strong>${esc(f.material?.name ?? f.customName ?? 'قماش')}${f.note ? ` <span class="note-inline">· ${esc(f.note)}</span>` : ''}${matRollsHeader ? `<span class="note-inline">${esc(matRollsHeader)}</span>` : ''}</strong>
                        <span class="acc-total"><b>${fmtNum(f.quantity)}</b> ${esc(f.unit)}</span>
                      </div>
                    </div>
                  </div>
                  ${tableHtml}
                </div>`,
              };
            });

          preferHalf =
            fabrics.length === 1 && (fabricCards[0]?.sizeCount ?? 0) <= 6;
          body = renderPairGrid(fabricCards);
        }
      } else if (step.type === OrderStepType.ACCESSORIES) {
        if (accessories.length === 0 && !hasAccessoryPrepActivity) {
          emptyMessage =
            fabrics.length === 0
              ? 'أضف القماش لعرض الإكسسوارات'
              : 'لا توجد إكسسوارات مرتبطة';
        } else {
          const accessoryCards: PairCard[] = accessories.map((a) => {
            const accInMeters = isMeterUnit(a.unit);
            const thumbUri = materialFirstPhotoMap.get(a.id);

            const breakdownRows = a.breakdowns.map((b) => {
              const linkedColors = (
                b.clothColors?.length
                  ? b.clothColors
                  : b.clothColor
                    ? [b.clothColor]
                    : []
              )
                .map((c) => c.trim())
                .filter((c) => c && orderFabricColors.has(c.toLowerCase()));
              const linkedLabel = linkedColors.length
                ? linkedColors.join('، ')
                : b.clothColor || 'غير مرتبط';

              let displayQty = round3(Number(b.quantity || 0));
              let displayUnit = a.unit;

              if (accInMeters) {
                const perPiece =
                  b.qtyPerPiece != null ? Number(b.qtyPerPiece) : null;
                if (perPiece != null && perPiece > 0) {
                  displayQty = round3(Number(b.quantity || 0) / perPiece);
                } else if (linkedColors.length > 0) {
                  const linkedPieces = linkedColors.reduce(
                    (sum, c) =>
                      sum + (piecesByClothColor.get(c.toLowerCase()) ?? 0),
                    0,
                  );
                  if (linkedPieces > 0) displayQty = round3(linkedPieces);
                }
                displayUnit = 'قطعة';
              }

              return {
                color: b.color,
                linkedLabel,
                displayQty,
                displayUnit,
              };
            });

            const totalDisplayQty =
              breakdownRows.length > 0
                ? round3(
                    breakdownRows.reduce((sum, r) => sum + r.displayQty, 0),
                  )
                : round3(Number(a.quantity || 0));
            const totalDisplayUnit = accInMeters ? 'قطعة' : a.unit;

            return {
              fullWidth: accessories.length === 1,
              html: `<div class="subcard acc-card">
                <div class="acc-head">
                  ${thumbUri ? `<div class="acc-thumb"><img src="${thumbUri}" alt="" /></div>` : ''}
                  <div class="acc-head-text">
                    <div class="subcard-head" style="margin-bottom:0;">
                      <strong>${esc(a.material?.name ?? a.customName ?? 'إكسسوار')}</strong>
                      <span class="acc-total"><b>${fmtNum(totalDisplayQty)}</b> ${esc(totalDisplayUnit)}</span>
                    </div>
                    ${a.note?.trim() ? `<div class="note-line" style="margin:1px 0 0;"><b>ملاحظة:</b> ${esc(a.note.trim())}</div>` : ''}
                  </div>
                </div>
                ${
                  breakdownRows.length
                    ? `<table class="compact-table">
                        <thead>
                          <tr>
                            <th>اللون</th>
                            <th>القماش</th>
                            <th class="num">الكمية</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${breakdownRows
                            .map(
                              (r) => `<tr>
                                  <td class="single-cell">${esc(r.color)}</td>
                                  <td class="single-cell">${esc(r.linkedLabel)}</td>
                                  <td class="num"><b>${fmtNum(r.displayQty)}</b> ${esc(r.displayUnit)}</td>
                                </tr>`,
                            )
                            .join('')}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td colspan="2">المجموع</td>
                            <td class="num">${fmtNum(totalDisplayQty)} ${esc(totalDisplayUnit)}</td>
                          </tr>
                        </tfoot>
                      </table>`
                    : ''
                }
              </div>`,
            };
          });

          preferHalf = accessories.length === 1 && !hasAccessoryPrepActivity;

          const accessoriesListHtml = accessories.length
            ? renderPairGrid(accessoryCards)
            : `<p class="empty">${
                fabrics.length === 0
                  ? 'لم يتم إضافة أقمشة بعد.'
                  : 'لا توجد إكسسوارات مرتبطة بألوان هذا الطلب.'
              }</p>`;

          let prepHtml = '';
          if (hasAccessoryPrepActivity) {
            const prepCards: PairCard[] = [];

            if (prepItems.length > 0) {
              prepCards.push({
                fullWidth: prepBatches.length === 0,
                html: `<div class="subcard">
                  <div class="sub-heading" style="margin-top:0;">
                    <span>تجهيز الإكسسوارات</span>
                    <span class="inline-chips">
                      <span class="stat-chip stat-extra">لم يُرسل: <b>${prepTotals.notSentQty}</b></span>
                      <span class="stat-chip stat-rem">تجهيز: <b>${prepTotals.inPrepQty}</b></span>
                      <span class="stat-chip stat-done">جاهز: <b>${prepTotals.readyQty}</b></span>
                      ${prepTotals.needsFixQty > 0 ? `<span class="stat-chip stat-bad">تعديل: <b>${prepTotals.needsFixQty}</b></span>` : ''}
                    </span>
                  </div>
                  <table class="compact-table">
                    <thead>
                      <tr>
                        <th>الإكسسوار · اللون</th>
                        <th class="num">مطلوب</th>
                        <th class="num">لم يُرسل</th>
                        <th class="num">تجهيز</th>
                        <th class="num">جاهز</th>
                        ${prepTotals.needsFixQty > 0 ? '<th class="num">تعديل</th>' : ''}
                      </tr>
                    </thead>
                    <tbody>
                      ${prepItems
                        .map(
                          (it) => `<tr>
                            <td class="single-cell"><b>${esc(it.accessoryName)}</b> · ${esc(it.accessoryColor)}${it.clothColor ? ` <span class="note-inline">(${esc(it.clothColor)})</span>` : ''}${it.processes.length ? ` <span class="cell-sub">· ${esc(it.processes.join('، '))}</span>` : ''}${it.note ? ` <span class="note-inline">· ${esc(it.note)}</span>` : ''}</td>
                            <td class="num">${fmtNum(it.neededQty)}</td>
                            <td class="num">${fmtNum(it.notSentQty)}</td>
                            <td class="num ${it.inPrepQty > 0 ? 'num-wn' : ''}">${fmtNum(it.inPrepQty)}</td>
                            <td class="num num-ok">${fmtNum(it.readyQty)}</td>
                            ${prepTotals.needsFixQty > 0 ? `<td class="num ${it.needsFixQty > 0 ? 'num-bad' : ''}">${fmtNum(it.needsFixQty)}</td>` : ''}
                          </tr>`,
                        )
                        .join('')}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>الإجمالي</td>
                        <td class="num">${fmtNum(prepTotals.neededQty)}</td>
                        <td class="num">${fmtNum(prepTotals.notSentQty)}</td>
                        <td class="num">${fmtNum(prepTotals.inPrepQty)}</td>
                        <td class="num">${fmtNum(prepTotals.readyQty)}</td>
                        ${prepTotals.needsFixQty > 0 ? `<td class="num">${fmtNum(prepTotals.needsFixQty)}</td>` : ''}
                      </tr>
                    </tfoot>
                  </table>
                </div>`,
              });
            }

            // if (prepBatches.length > 0) {
            //   prepCards.push({
            //     fullWidth: prepItems.length === 0,
            //     html: `<div class="subcard">
            //       <div class="sub-heading" style="margin-top:0;">دفعات المشاغل (${prepBatches.length})</div>
            //       <table class="compact-table">
            //         <thead>
            //           <tr>
            //             <th>المشغل · العملية</th>
            //             <th>البند</th>
            //             <th class="num">مرسل</th>
            //             <th class="num">جاهز</th>
            //             <th class="num">متبقي</th>
            //             <th class="num">أجر</th>
            //           </tr>
            //         </thead>
            //         <tbody>
            //           ${prepBatches
            //             .map((b) => {
            //               const sent = round3(Number(b.sentQty || 0));
            //               const ready = round3(
            //                 b.receipts.reduce(
            //                   (s, r) => s + Number(r.readyQty || 0),
            //                   0,
            //                 ),
            //               );
            //               const fix = round3(
            //                 b.receipts.reduce(
            //                   (s, r) => s + Number(r.needsFixQty || 0),
            //                   0,
            //                 ),
            //               );
            //               const rem = Math.max(0, round3(sent - ready - fix));
            //               const accName =
            //                 b.orderMaterial.material?.name ??
            //                 b.orderMaterial.customName ??
            //                 'إكسسوار';
            //               const colorLabel = b.clothColor
            //                 ? `${b.accessoryColor} (${b.clothColor})`
            //                 : b.accessoryColor;

            //               return `<tr>
            //                 <td class="single-cell"><b>${esc(b.workshop.name)}</b> · ${esc(b.processName)}${b.note?.trim() ? ` <span class="cell-sub">· ${esc(b.note.trim())}</span>` : ''}</td>
            //                 <td class="single-cell">${esc(accName)} · ${esc(colorLabel)}</td>
            //                 <td class="num">${fmtNum(sent)}</td>
            //                 <td class="num num-ok">${fmtNum(ready)}${fix > 0 ? `<span class="num-bad">/${fmtNum(fix)}ت</span>` : ''}</td>
            //                 <td class="num ${rem > 0 ? 'num-wn' : ''}">${fmtNum(rem)}</td>
            //                 <td class="num">${b.ratePerPieceMinor > 0 ? `${b.ratePerPieceMinor}` : '—'}</td>
            //               </tr>`;
            //             })
            //             .join('')}
            //         </tbody>
            //       </table>
            //     </div>`,
            //   });
            // }

            prepHtml = prepCards.length
              ? `<div style="margin-top:4px;">${renderPairGrid(prepCards)}</div>`
              : '';
          } else if (allAccessories.length > 0) {
            prepHtml = `<p class="empty" style="margin-top:3px;">لم يتم تسجيل عمليات تجهيز إكسسوار بعد.</p>`;
          }

          body = `${accessoriesListHtml}${prepHtml}`;
        }
      } else if (step.type === OrderStepType.CUTTING) {
        if (totalCut === 0) {
          emptyMessage = lineStats.length
            ? 'لم يتم تسجيل قص بعد'
            : 'لا توجد بنود إنتاج';
        } else {
          const mat = renderProductionMatrix(lineStats, (l) => ({
            done: l.cutQty,
            bad: l.openHoldQty,
            badTag: '!',
          }));
          preferHalf = true;

          if (mat.usedMatrix) {
            body = mat.html;
          } else {
            const showHold = totalOpenHold > 0;
            body = `<table class="grouped-table compact-table">
                <thead>
                  <tr>
                    <th>اللون · المقاس</th>
                    <th class="num">مطلوب</th>
                    <th class="num">مقصوص</th>
                    <th class="num">متبقي</th>
                    ${showHold ? '<th class="num">معلق</th>' : ''}
                  </tr>
                </thead>
                <tbody>
                  ${lineStats
                    .map(
                      (l, i) => `<tr${lineRowCls[i]}>
                        <td class="single-cell"><b>${esc(l.color)}</b> · ${esc(l.size)}</td>
                        <td class="num">${l.orderedQty}</td>
                        <td class="num num-ok">${l.cutQty}</td>
                        <td class="num ${l.remainingToCut > 0 ? 'num-wn' : ''}">${l.remainingToCut}</td>
                        ${showHold ? `<td class="num ${l.openHoldQty > 0 ? 'num-bad' : ''}">${l.openHoldQty}</td>` : ''}
                      </tr>`,
                    )
                    .join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td>الإجمالي</td>
                    <td class="num">${totalOrdered}</td>
                    <td class="num">${totalCut}</td>
                    <td class="num">${Math.max(0, totalOrdered - totalCut)}</td>
                    ${showHold ? `<td class="num">${totalOpenHold}</td>` : ''}
                  </tr>
                </tfoot>
              </table>`;
          }
        }
      } else if (step.type === OrderStepType.WORKSHOP) {
        if (allBatches.length === 0) {
          emptyMessage = 'لا توجد دفعات مشاغل';
        } else {
          preferHalf = true;
          body = `<table class="compact-table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>تاريخ التسليم</th>
                  <th>المشغل · البند</th>
                  <th class="num">مرسل</th>
                  <th class="num">مستلم</th>
                  <th class="num">متبقي</th>
                  <th class="num">أجر</th>
                </tr>
              </thead>
              <tbody>
                ${allBatches
                  .map((b) => {
                    const rec = b.receipts.reduce((s, r) => s + r.quantity, 0);
                    const rem = Math.max(0, b.sentQty - rec);
                    const receiptDates = [
                      ...new Set(b.receipts.map((r) => fmtDate(r.createdAt))),
                    ];
                    const deliveryDate =
                      receiptDates.length > 0 ? receiptDates.join('، ') : '—';
                    return `<tr>
                      <td class="num">${fmtDate(b.createdAt)}</td>
                      <td class="num">${deliveryDate}</td>
                      <td class="single-cell"><b>${esc(b.workshop.name)}</b> · ${esc(b.orderLine.color)} (${esc(b.orderLine.size)})${b.note?.trim() ? ` <span class="cell-sub">· ${esc(b.note.trim())}</span>` : ''}</td>
                      <td class="num">${b.sentQty}</td>
                      <td class="num num-ok">${rec}</td>
                      <td class="num ${rem > 0 ? 'num-wn' : ''}">${rem}</td>
                      <td class="num">${b.ratePerPieceMinor}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="3">الإجمالي</td>
                  <td class="num">${totalWorkshopSent}</td>
                  <td class="num">${totalWorkshopRec}</td>
                  <td class="num">${Math.max(0, totalWorkshopSent - totalWorkshopRec)}</td>
                  <td class="num">ل.س</td>
                </tr>
              </tfoot>
            </table>`;
        }
      } else if (
        step.type === OrderStepType.IRONING ||
        step.type === OrderStepType.ACCESSORY_FITTING
      ) {
        const isIron = step.type === OrderStepType.IRONING;
        const totalDone = isIron ? totalIroned : totalFitted;
        if (totalDone === 0) {
          emptyMessage = isIron
            ? 'لم يتم تسجيل كوي و امبلاج بعد'
            : 'لم يتم تسجيل تركيب بعد';
        } else {
          const mat = renderProductionMatrix(lineStats, (l) => ({
            done: isIron ? l.ironedQty : l.fittedQty,
          }));
          preferHalf = true;

          if (mat.usedMatrix) {
            body = mat.html;
          } else {
            body = `<table class="grouped-table compact-table">
                <thead>
                  <tr>
                    <th>اللون · المقاس</th>
                    <th class="num">مطلوب</th>
                    <th class="num">مشغل</th>
                    <th class="num">${isIron ? 'كوي و امبلاج' : 'مركّب'}</th>
                    <th class="num">متبقي</th>
                  </tr>
                </thead>
                <tbody>
                  ${lineStats
                    .map((l, i) => {
                      const doneVal = isIron ? l.ironedQty : l.fittedQty;
                      const remVal = isIron
                        ? l.remainingToIron
                        : l.remainingToFit;
                      return `<tr${lineRowCls[i]}>
                        <td class="single-cell"><b>${esc(l.color)}</b> · ${esc(l.size)}</td>
                        <td class="num">${l.orderedQty}</td>
                        <td class="num">${l.workshopReceived}</td>
                        <td class="num num-ok">${doneVal}</td>
                        <td class="num ${remVal > 0 ? 'num-wn' : ''}">${remVal}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td>الإجمالي</td>
                    <td class="num">${totalOrdered}</td>
                    <td class="num">${totalWorkshopRec}</td>
                    <td class="num">${totalDone}</td>
                    <td class="num">${Math.max(0, totalOrdered - totalDone)}</td>
                  </tr>
                </tfoot>
              </table>`;
          }
        }
      } else if (step.type === OrderStepType.FINAL_CHECK) {
        if (totalQcPassed + totalQcRejected === 0) {
          emptyMessage = 'لم يتم تسجيل فحص نهائي';
        } else {
          const mat = renderProductionMatrix(lineStats, (l) => ({
            done: l.qcPassed,
            bad: l.qcRejected,
            badTag: '-',
          }));
          preferHalf = true;

          if (mat.usedMatrix) {
            body = mat.html;
          } else {
            const showRej = totalQcRejected > 0;
            body = `<table class="grouped-table compact-table">
                <thead>
                  <tr>
                    <th>اللون · المقاس</th>
                    <th class="num">مطلوب</th>
                    <th class="num">ناجح</th>
                    ${showRej ? '<th class="num">مرفوض</th>' : ''}
                    <th class="num">متبقي</th>
                  </tr>
                </thead>
                <tbody>
                  ${lineStats
                    .map(
                      (l, i) => `<tr${lineRowCls[i]}>
                        <td class="single-cell"><b>${esc(l.color)}</b> · ${esc(l.size)}</td>
                        <td class="num">${l.orderedQty}</td>
                        <td class="num num-ok">${l.qcPassed}</td>
                        ${showRej ? `<td class="num ${l.qcRejected > 0 ? 'num-bad' : ''}">${l.qcRejected}</td>` : ''}
                        <td class="num ${l.remainingForQc > 0 ? 'num-wn' : ''}">${l.remainingForQc}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td>الإجمالي</td>
                    <td class="num">${totalOrdered}</td>
                    <td class="num">${totalQcPassed}</td>
                    ${showRej ? `<td class="num">${totalQcRejected}</td>` : ''}
                    <td class="num">${Math.max(0, totalOrdered - totalQcPassed)}</td>
                  </tr>
                </tfoot>
              </table>`;
          }
        }
      } else if (step.type === OrderStepType.DELIVERY) {
        const hasLogs = order.deliveries.length > 0 || order.returns.length > 0;
        const hasTotals = totalDelivered > 0 || totalReturned > 0;

        if (!hasLogs && !hasTotals) {
          emptyMessage = 'لم يتم تسجيل تسليم أو مرتجع';
        } else {
          const deliveryCards: PairCard[] = [];

          if (hasTotals) {
            const mat = renderProductionMatrix(lineStats, (l) => ({
              done: l.deliveredQty,
              bad: l.returnedQty,
              badTag: '↩',
            }));
            const showRet = totalReturned > 0;
            const summaryHtml = mat.usedMatrix
              ? mat.html
              : `<table class="grouped-table compact-table">
                  <thead>
                    <tr>
                      <th>اللون · المقاس</th>
                      <th class="num">مطلوب</th>
                      <th class="num">مسلّم</th>
                      <th class="num">متبقي</th>
                      ${showRet ? '<th class="num">مرتجع</th>' : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${lineStats
                      .map(
                        (l, i) => `<tr${lineRowCls[i]}>
                          <td class="single-cell"><b>${esc(l.color)}</b> · ${esc(l.size)}</td>
                          <td class="num">${l.orderedQty}</td>
                          <td class="num num-ok">${l.deliveredQty}</td>
                          <td class="num ${l.remainingToDeliver > 0 ? 'num-wn' : ''}">${l.remainingToDeliver}</td>
                          ${showRet ? `<td class="num ${l.returnedQty > 0 ? 'num-bad' : ''}">${l.returnedQty}</td>` : ''}
                        </tr>`,
                      )
                      .join('')}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>الإجمالي</td>
                      <td class="num">${totalOrdered}</td>
                      <td class="num">${totalDelivered}</td>
                      <td class="num">${Math.max(0, totalOrdered - totalDelivered)}</td>
                      ${showRet ? `<td class="num">${totalReturned}</td>` : ''}
                    </tr>
                  </tfoot>
                </table>`;

            deliveryCards.push({
              fullWidth: !hasLogs,
              html: hasLogs
                ? `<div class="subcard"><div class="sub-heading" style="margin-top:0;">ملخص التسليم</div>${summaryHtml}</div>`
                : summaryHtml,
            });
          }

          if (order.deliveries.length > 0) {
            deliveryCards.push({
              html: `<div class="subcard">
                <div class="sub-heading" style="margin-top:0;">سجل التسليمات (${order.deliveries.length})</div>
                <table class="compact-table">
                  <thead>
                    <tr>
                      <th>التاريخ</th>
                      <th>القطع والملاحظة</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${order.deliveries
                      .map((d) => {
                        const itemsText = d.items
                          .map((it) => {
                            const ln = lineMap.get(it.orderLineId);
                            return ln
                              ? `${esc(ln.color)}(${esc(ln.size)}): <b>${it.quantity}</b>`
                              : `${it.quantity}`;
                          })
                          .join('، ');
                        return `<tr>
                          <td class="num">${fmtDate(d.createdAt)}</td>
                          <td class="single-cell">${itemsText}${d.note?.trim() ? ` <span class="cell-sub">· ${esc(d.note.trim())}</span>` : ''}</td>
                        </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`,
            });
          }

          if (order.returns.length > 0) {
            deliveryCards.push({
              html: `<div class="subcard">
                <div class="sub-heading" style="margin-top:0;">سجل المرتجعات (${order.returns.length})</div>
                <table class="compact-table">
                  <thead>
                    <tr>
                      <th>التاريخ</th>
                      <th>البنود والسبب</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${order.returns
                      .map((r) => {
                        const itemsText = r.items
                          .map((it) => {
                            const ln = lineMap.get(it.orderLineId);
                            return `${ln ? `${esc(ln.color)}(${esc(ln.size)})` : 'بند'}: <b>${it.quantity}</b> (${esc(DISPOSITION_AR[it.disposition])})`;
                          })
                          .join('، ');
                        return `<tr>
                          <td class="num">${fmtDate(r.createdAt)}</td>
                          <td class="single-cell">${itemsText}${r.reason?.trim() ? ` <span class="cell-sub">· ${esc(r.reason.trim())}</span>` : ''}</td>
                        </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`,
            });
          }

          preferHalf = !hasLogs;
          body =
            deliveryCards.length === 1 && preferHalf
              ? deliveryCards[0].html
              : renderPairGrid(deliveryCards);
        }
      }

      const effectiveStatus: OrderStepStatus =
        emptyMessage && step.status === OrderStepStatus.IN_PROGRESS
          ? OrderStepStatus.NOT_STARTED
          : step.status;

      const isNotStarted = effectiveStatus === OrderStepStatus.NOT_STARTED;
      const stepTitle = isNotStarted
        ? STEP_LABELS[step.type]
        : `${idx + 1}. ${STEP_LABELS[step.type]}`;
      const progress = getStepProgress(step.type, effectiveStatus);

      if (emptyMessage && !hasNoteOrHolds) {
        return {
          kind: 'compact',
          html: `<div class="compact-tile">
            <div class="compact-tile-top">
              <span class="compact-title">${esc(stepTitle)}</span>
              <span class="pill ${statusPillClass(effectiveStatus)}">${esc(STATUS_LABELS[effectiveStatus])}</span>
            </div>
            ${!isNotStarted ? `<div class="compact-msg">${esc(emptyMessage)}</div>` : ''}
          </div>`,
        };
      }

      if (emptyMessage && !body) {
        body = `<p class="empty">${esc(emptyMessage)}</p>`;
        preferHalf = true;
      }

      const stageHoldsHtml = stageHolds.length
        ? `<div class="rework-box">${stageHolds
            .map(
              (h) =>
                `<div class="rework-line">• <b>${esc(h.orderLine.color)} (${esc(h.orderLine.size)})</b> — ${h.quantity}: ${esc(h.reason)}</div>`,
            )
            .join('')}</div>`
        : '';

      const sectionHtml = `<section class="section ${preferHalf ? 'section-half' : ''}">
        <div class="section-head">
          <div class="head-title-group">
            <h2>${esc(stepTitle)}</h2>
            ${progress && !emptyMessage ? renderInlineProgress(progress) : ''}
          </div>
          <span class="pill ${statusPillClass(effectiveStatus)}">${esc(STATUS_LABELS[effectiveStatus])}</span>
        </div>
        ${step.note?.trim() ? `<div class="step-note"><b>ملاحظة:</b> ${esc(step.note.trim())}</div>` : ''}
        ${stageHoldsHtml}
        <div class="section-body">${body}</div>
      </section>`;

      return {
        kind: preferHalf ? 'half' : 'full',
        html: sectionHtml,
      };
    });

    const stepsHtml = packSectionBlocks(stepBlocks);

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4; margin: 4mm 4mm 10mm 4mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0F1A2F;
      background: #FFF;
      font-size: 11.5px;
      line-height: 1.25;
      direction: rtl;
    }

    /* Header */
    .header {
      border: 1px solid #CFDDF0;
      border-top: 2.5px solid #1D4ED8;
      border-radius: 5px;
      padding: 4px 7px;
      background: #F8F9FD;
      margin-bottom: 4px;
      break-inside: avoid;
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      margin-bottom: 3px;
      flex-wrap: nowrap;
    }
    .header-title-row {
      display: flex;
      align-items: baseline;
      gap: 5px;
      flex-wrap: nowrap;
      min-width: 0;
      overflow: hidden;
    }
    .order-num { font-size: 14.5px; font-weight: 800; color: #1D4ED8; margin: 0; white-space: nowrap; flex-shrink: 0; }
    .order-title { font-size: 12px; font-weight: 700; color: #0F1A2F; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .export-date { font-size: 10px; color: #6B7A8F; white-space: nowrap; flex-shrink: 0; }
    .info-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }
    .info-box { background: #FFF; border: 1px solid #CFDDF0; border-radius: 4px; padding: 2.5px 5px; min-width: 0; overflow: hidden; }
    .info-label { font-size: 9px; color: #6B7A8F; display: block; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .info-val { font-size: 11px; font-weight: 700; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .order-note {
      margin-top: 3px;
      padding: 2px 6px;
      background: #FFF;
      border-right: 2.5px solid #1D4ED8;
      border-radius: 3px;
      color: #4F6178;
      font-size: 10.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .repeat-banner {
      margin-top: 3px;
      padding: 2px 6px;
      background: #EEF4FF;
      border: 1px solid #C7D8FA;
      border-radius: 4px;
      color: #1D4ED8;
      font-size: 10.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .repeat-note { color: #4F6178; font-weight: 400; }

    /* Sections */
    .section {
      border: 1px solid #CFDDF0;
      border-radius: 5px;
      margin-bottom: 4px;
    }
    .pair-sections { margin-bottom: 4px; }
    .pair-sections .section { margin-bottom: 0; height: 100%; }
    .single-section { margin-bottom: 4px; }
    .single-section .section { margin-bottom: 0; }

    .hold-section { border-color: #C81E1E; }
    .hold-section .section-head { background: #F8E4E4; color: #9F1D25; }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 4px;
      padding: 3px 6px;
      background: #DBEAFF;
      border-bottom: 1px solid #CFDDF0;
      border-radius: 4px 4px 0 0;
      flex-wrap: nowrap;
      break-after: avoid;
      page-break-after: avoid;
    }
    .head-title-group {
      display: flex;
      align-items: center;
      flex-wrap: nowrap;
      gap: 5px;
      min-width: 0;
      overflow: hidden;
    }
    .section-head h2 { margin: 0; font-size: 12px; font-weight: 800; white-space: nowrap; flex-shrink: 0; }

    /* Inline Progress inside section-head */
    .head-progress {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 9.5px;
      color: #334155;
      background: rgba(255, 255, 255, 0.8);
      border: 1px solid #C7D8FA;
      border-radius: 3px;
      padding: 0.5px 4px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hp-text { color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hp-bar {
      display: inline-block;
      width: 28px;
      height: 4px;
      background: #DCE6F3;
      border-radius: 999px;
      overflow: hidden;
      flex-shrink: 0;
    }
    .hp-fill {
      display: block;
      height: 100%;
      background: #1D4ED8;
      border-radius: 999px;
    }
    .hp-fill.fill-ok { background: #0F9D58; }
    .hp-pct { font-weight: 800; color: #1D4ED8; flex-shrink: 0; }

    /* Up to 4-column mini-grid for unstarted / skipped steps */
    .compact-grid {
      display: grid;
      gap: 4px;
      margin-bottom: 4px;
      break-inside: avoid;
    }
    .compact-cols-1 { grid-template-columns: 1fr; }
    .compact-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .compact-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .compact-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .compact-tile {
      border: 1px solid #DCE6F3;
      border-radius: 4px;
      background: #F8FAFD;
      padding: 3px 6px;
      min-width: 0;
      overflow: hidden;
    }
    .compact-tile-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 4px;
      flex-wrap: nowrap;
    }
    .compact-title { font-size: 10.5px; font-weight: 800; color: #1E293B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .compact-msg { font-size: 9.5px; color: #6B7A8F; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .section-body { padding: 4px 5px; }
    .pill { padding: 0.5px 6px; border-radius: 999px; font-size: 9px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
    .pill-ok { background: #E2F3EB; color: #0F9D58; }
    .pill-wn { background: #FFF1E3; color: #b55b00; }
    .pill-bad { background: #F8E4E4; color: #9F1D25; }
    .pill-muted { background: #FFF; color: #6B7A8F; border: 1px solid #CFDDF0; }

    .step-note {
      margin: 3px 5px 0;
      padding: 2px 6px;
      background: #F8F9FD;
      border-radius: 3px;
      color: #334155;
      font-size: 10px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rework-box {
      margin: 3px 5px 0;
      padding: 2.5px 6px;
      background: #F8E4E4;
      border-radius: 3px;
      color: #9F1D25;
      font-size: 10px;
      break-inside: avoid;
    }
    .rework-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 1px; }
    .rework-line:last-child { margin-bottom: 0; }

    /* Rigid 2-column grid so paired items sit side-by-side without leaving blank page gaps */
    .pair-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 4px;
      align-items: stretch;
      margin-bottom: 4px;
    }
    .pair-grid:last-child { margin-bottom: 0; }
    .pair-cell {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .pair-cell > .subcard,
    .pair-cell > .section {
      flex: 1;
      margin-bottom: 0;
    }
    .single-row { margin-bottom: 4px; }
    .single-row:last-child { margin-bottom: 0; }
    .single-row > .subcard { margin-bottom: 0; }

    .subcard {
      border: 1px solid #E2EAF5;
      border-radius: 4px;
      padding: 4px 5px;
      margin-bottom: 4px;
    }
    .subcard:last-child { margin-bottom: 0; }
    .subcard-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: nowrap;
      gap: 4px;
      margin-bottom: 2px;
      font-size: 11px;
      break-after: avoid;
    }
    .subcard-head strong {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .subcard-meta {
      white-space: nowrap;
      flex-shrink: 0;
      font-size: 10px;
      color: #4F6178;
    }

    /* Compact card header with inline thumbnail */
    .acc-card { display: flex; flex-direction: column; }
    .acc-head {
      display: flex;
      gap: 5px;
      align-items: center;
      margin-bottom: 2px;
    }
    .acc-thumb {
      width: 30px;
      height: 30px;
      flex-shrink: 0;
      border: 1px solid #CFDDF0;
      border-radius: 3px;
      overflow: hidden;
    }
    .acc-thumb img { width: 100%; height: 100%; object-fit: cover; }
    .acc-head-text { flex: 1; min-width: 0; }
    .acc-total { font-size: 10px; color: #1D4ED8; white-space: nowrap; flex-shrink: 0; }

    .rolls-cell {
      vertical-align: middle;
      font-weight: 700;
      color: #1D4ED8;
      white-space: nowrap;
    }
    .zero { color: #B0BDCE; }
    .sub-ord { color: #7C8CA3; font-size: 8.5px; font-weight: 400; }
    .bad-tag { color: #C81E1E; font-size: 8.5px; font-weight: 700; margin-right: 2px; }

    .meta-inline {
      display: flex;
      flex-wrap: nowrap;
      gap: 6px;
      font-size: 10px;
      color: #4F6178;
      margin-bottom: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .note-line {
      color: #4F6178;
      font-size: 10px;
      margin-bottom: 1.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .note-inline { color: #4F6178; font-size: 9.5px; font-weight: 400; }
    .files-block {
      margin-top: 2px;
      padding-top: 2px;
      border-top: 1px dashed #CFDDF0;
    }
    .file-line {
      font-size: 10px;
      color: #1D4ED8;
      margin-bottom: 1px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .file-line:last-child { margin-bottom: 0; }

    .sub-heading {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: nowrap;
      gap: 4px;
      font-weight: 800;
      font-size: 11px;
      color: #334155;
      margin: 3px 0 2px;
      break-after: avoid;
      white-space: nowrap;
    }
    .inline-chips { display: flex; flex-wrap: nowrap; gap: 3px; flex-shrink: 0; }
    .stat-chip {
      font-size: 9.5px;
      padding: 0.5px 4px;
      border-radius: 3px;
      background: #FFF;
      border: 1px solid #CFDDF0;
      color: #334155;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .stat-done { background: #E2F3EB; border-color: #B7E4CE; color: #0B6B3B; }
    .stat-rem { background: #FFF1E3; border-color: #F6D2AE; color: #9A4A00; }
    .stat-extra { background: #FFF; border-color: #D8E1EE; color: #4F6178; }
    .stat-bad { background: #F8E4E4; border-color: #E5B4B4; color: #9F1D25; }

    .photo-grid { display: flex; flex-wrap: nowrap; gap: 3px; margin: 2px 0 0; overflow: hidden; }
    .photo-item { width: 42px; height: 34px; border: 1px solid #CFDDF0; border-radius: 3px; overflow: hidden; flex-shrink: 0; }
    .photo-item img { width: 100%; height: 100%; object-fit: cover; }

    /* Single-Line Tables */
    table {
      width: 100%;
      table-layout: auto;
      border-collapse: collapse;
      margin-top: 2px;
      font-size: 10px;
    }
    table.compact-table th,
    table.compact-table td {
      padding: 2px 4px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td {
      border: 1px solid #CFDDF0;
      padding: 2px 4px;
      text-align: right;
      vertical-align: middle;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    th {
      background: #F1F5FB;
      color: #334155;
      font-weight: 800;
      font-size: 9.5px;
    }
    tbody tr:nth-child(even) { background: #FAFBFD; }
    table.grouped-table tbody tr { background: #FFF; }
    table.grouped-table tbody tr.color-group-alt { background: #EEF4FF; }
    tfoot td {
      background: #EEF4FF;
      font-weight: 800;
      color: #0F1A2F;
      border-top: 1.5px solid #B7CBE8;
    }
    .num {
      text-align: center;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .num-ok { color: #0F9D58; font-weight: 700; }
    .num-wn { color: #b55b00; font-weight: 700; }
    .num-bad { color: #C81E1E; font-weight: 700; }
    .color-cell {
      max-width: 90px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .single-cell {
      max-width: 170px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .cell-sub {
      font-size: 9px;
      color: #6B7A8F;
      font-weight: 400;
    }
    .empty { margin: 0; color: #6B7A8F; font-size: 10px; white-space: nowrap; }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-top">
      <div class="header-title-row">
        <h1 class="order-num">تقرير الطلب ${esc(order.orderNumber)}</h1>
        <span class="order-title">· ${esc(order.title || 'بدون عنوان')}</span>
      </div>
      <div class="export-date">تصدير: ${fmtDate(new Date(), true)}</div>
    </div>
    <div class="info-grid">
      <div class="info-box"><span class="info-label">رقم الموديل</span><span class="info-val">${esc(modelCode)}</span></div>
      <div class="info-box"><span class="info-label">الموسم</span><span class="info-val">${esc(order.season?.trim() || '—')}</span></div>
      <div class="info-box"><span class="info-label">الزبون</span><span class="info-val">${esc(order.customer.name)}</span></div>
      <div class="info-box"><span class="info-label">تاريخ الإنشاء</span><span class="info-val">${fmtDate(order.createdAt)}</span></div>
      <div class="info-box"><span class="info-label">الإنجاز العام</span><span class="info-val">${doneSteps}/${order.steps.length} مراحل · ${totalOrdered} قطعة</span></div>
    </div>
    ${order.note?.trim() ? `<div class="order-note"><b>ملاحظات الطلب:</b> ${esc(order.note.trim())}</div>` : ''}
    ${repeatBannerHtml}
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
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: `
          <div style="width:100%;padding:0 5mm;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-size:9.5px;color:#6B7A8F;display:flex;justify-content:space-between;align-items:center;" dir="rtl">
            <span>طلب #${esc(order.orderNumber)} · موديل ${esc(modelCode)}${order.season?.trim() ? ` · ${esc(order.season.trim())}` : ''}</span>
            <span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span>
          </div>`,
        margin: { top: '4mm', bottom: '10mm', left: '4mm', right: '4mm' },
      });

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
