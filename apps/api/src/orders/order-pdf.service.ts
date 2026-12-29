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

interface ColumnBlock {
  kind: 'compact' | 'full';
  html: string;
}

interface RollInfo {
  key: string;
  originalRolls: number[];
  rollsCount: number | null;
  weight: number | null;
  meters: number | null;
  variantHeight: number | null;
  unitLabel: string;
  rollsCellText: string;
  weightCellText: string;
}

interface PatternPhotoMeta {
  uri: string;
  spreadingLocation: string | null;
  length: string | null;
  width: string | null;
  size: string | null;
  extraNote: string | null;
}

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

function fmtOptNum(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(v).trim() || null;
}

function isMeterUnit(unit?: string | null): boolean {
  const u = (unit ?? '').trim().toLowerCase();
  return (
    u === 'متر' || u === 'م' || u === 'm' || u === 'meter' || u === 'meters'
  );
}

function formatRollUnit(unit?: string | null): string {
  const u = (unit ?? '').trim().toLowerCase();
  if (u === 'كغ' || u === 'كيلو' || u === 'kg') return 'كيلو';
  if (isMeterUnit(u)) return 'متر';
  return (unit ?? '').trim();
}

function fmtDate(iso?: Date | string | null, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (!withTime) return date;
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function stripStatusEditPhrase(raw?: string | null): string {
  return (raw ?? '')
    .replace(/تعديل\s*(?:ال)?حال[ةه]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s·\-–:،]+|[\s·\-–:،]+$/g, '')
    .trim();
}

function sampleStatusPillClass(status: string): string {
  if (status === 'APPROVED') return 'pill-ok';
  if (status === 'REJECTED') return 'pill-bad';
  return 'pill-muted';
}

function isPackagingRecord(rec: Record<string, unknown>): boolean {
  const raw = String(
    rec.type ?? rec.kind ?? rec.stage ?? rec.subStage ?? rec.note ?? '',
  )
    .trim()
    .toLowerCase();
  return (
    raw.includes('pack') ||
    raw.includes('امبلاج') ||
    raw.includes('أمبلاج') ||
    raw.includes('تغليف')
  );
}

function extractPatternAttachmentMeta(
  uri: string,
  rawNote?: string | null,
  fallbackLocation?: string | null,
): PatternPhotoMeta {
  const fallbackLoc = fallbackLocation?.trim() || null;
  const note = rawNote?.trim() || '';

  if (!note) {
    return {
      uri,
      spreadingLocation: fallbackLoc,
      length: null,
      width: null,
      size: null,
      extraNote: null,
    };
  }

  if (note.startsWith('{') && note.endsWith('}')) {
    try {
      const parsed = JSON.parse(note) as Record<string, unknown>;
      const locVal =
        parsed.spreadingLocation ?? parsed.location ?? parsed['مكان المد'];
      const lenVal =
        parsed.length ?? parsed.height ?? parsed['الطول'] ?? parsed['طول'];
      const widVal = parsed.width ?? parsed['العرض'] ?? parsed['عرض'];
      const sizeVal = parsed.size ?? parsed['القياس'] ?? parsed['قياس'];
      const noteVal = parsed.note ?? parsed['ملاحظة'];

      return {
        uri,
        spreadingLocation:
          locVal != null && String(locVal).trim()
            ? String(locVal).trim()
            : fallbackLoc,
        length:
          lenVal != null && String(lenVal).trim()
            ? String(lenVal).trim()
            : null,
        width:
          widVal != null && String(widVal).trim()
            ? String(widVal).trim()
            : null,
        size:
          sizeVal != null && String(sizeVal).trim()
            ? String(sizeVal).trim()
            : null,
        extraNote:
          noteVal != null && String(noteVal).trim()
            ? String(noteVal).trim()
            : null,
      };
    } catch {
      // Fall through to text parsing
    }
  }

  let spreadingLocation: string | null = null;
  let length: string | null = null;
  let width: string | null = null;
  let size: string | null = null;
  const unmatched: string[] = [];

  const parts = note
    .split(/[\n|·؛;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    const locMatch = part.match(
      /^(?:مكان\s*المد|spreading\s*location|location)\s*[:=-]\s*(.+)$/i,
    );
    if (locMatch) {
      spreadingLocation = locMatch[1].trim() || null;
      continue;
    }
    const lenMatch = part.match(/^(?:ال?طول|length|height)\s*[:=-]\s*(.+)$/i);
    if (lenMatch) {
      length = lenMatch[1].trim() || null;
      continue;
    }
    const widMatch = part.match(/^(?:ال?عرض|width)\s*[:=-]\s*(.+)$/i);
    if (widMatch) {
      width = widMatch[1].trim() || null;
      continue;
    }
    const sizeMatch = part.match(/^(?:ال?قياس|size)\s*[:=-]\s*(.+)$/i);
    if (sizeMatch) {
      size = sizeMatch[1].trim() || null;
      continue;
    }
    unmatched.push(part);
  }

  return {
    uri,
    spreadingLocation: spreadingLocation ?? fallbackLoc,
    length,
    width,
    size,
    extraNote: unmatched.length > 0 ? unmatched.join(' · ') : null,
  };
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

function renderStepRight(
  status: OrderStepStatus,
  progress: StepProgress | null,
): string {
  if (status === OrderStepStatus.DONE) {
    return `<span class="pill pill-ok">مكتمل</span>`;
  }
  if (status === OrderStepStatus.SKIPPED) {
    return `<span class="pill pill-muted">متجاوز</span>`;
  }
  return renderInlineProgress(progress ?? { done: 0, remaining: 1, total: 1 });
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
  extraCol?: {
    header: string;
    cellForGroup: (group: T[]) => string;
    footer?: string;
  },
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

  const groups = [...byColor.values()];
  const bodyRows = groups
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
        ${extraCol ? `<td class="num date-cell">${esc(extraCol.cellForGroup(group))}</td>` : ''}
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

  const tightCls = sizes.length >= (extraCol ? 5 : 6) ? ' tight-matrix' : '';
  const html = `<table class="grouped-table compact-table${tightCls}">
    <thead>
      <tr>
        <th>اللون</th>
        ${sizes.map((sz) => `<th class="num">${esc(sz)}</th>`).join('')}
        <th class="num">مجموع</th>
        ${extraCol ? `<th class="num">${esc(extraCol.header)}</th>` : ''}
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
    <tfoot>
      <tr>
        <td>الإجمالي</td>
        ${footCells}
        <td class="num">${grandDone >= grandOrd ? grandDone : `${grandDone}/${grandOrd}`}</td>
        ${extraCol ? `<td class="num">${extraCol.footer !== undefined ? esc(extraCol.footer) : ''}</td>` : ''}
      </tr>
    </tfoot>
  </table>`;

  return { html, colorCount: byColor.size, usedMatrix: true };
}

/**
 * Executed inside Chromium right before page.pdf().
 * Always keeps a fixed 50/50 RTL two-column layout (right & left), measures
 * each step inside a real hidden .col-right container using the full printable
 * area (207mm x 292mm), fills each column top-to-bottom, and splits the
 * Workshop table cleanly between size groups (or rows inside a large group
 * while preserving the merged rowspan size column).
 */
const PACK_COLUMNS_SCRIPT = `(async () => {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  await Promise.all(
    Array.from(document.images).map((img) =>
      img.complete ? Promise.resolve() : img.decode().catch(() => {}),
    ),
  );

  const ruler = document.createElement('div');
  ruler.style.cssText = 'position:absolute;top:0;left:-9999px;width:207mm;height:292mm;visibility:hidden;pointer-events:none;';
  document.body.appendChild(ruler);
  const fullPagePx = ruler.getBoundingClientRect().height;
  ruler.remove();

  const stage = document.getElementById('measure-stage');
  const target = document.getElementById('pages-root');
  if (!stage || !target) return;

  const blocks = Array.from(stage.children).map((node) => ({
    kind: node.getAttribute('data-kind') || 'full',
    html: node.innerHTML,
    isContinuation: false,
  }));
  stage.remove();
  if (blocks.length === 0) return;

  const measureOuter = document.createElement('div');
  measureOuter.className = 'two-col-layout';
  measureOuter.style.cssText = 'position:absolute;top:0;left:-9999px;width:207mm;visibility:hidden;pointer-events:none;';
  const measureCol = document.createElement('div');
  measureCol.className = 'col-stack col-right';
  measureOuter.appendChild(measureCol);
  document.body.appendChild(measureOuter);

  const populateCol = (colEl, items) => {
    colEl.innerHTML = '';
    for (const item of items) {
      colEl.insertAdjacentHTML('beforeend', item.html);
    }
  };

  const measureItemsHeight = (items) => {
    if (items.length === 0) return 0;
    populateCol(measureCol, items);
    return Math.ceil(measureCol.getBoundingClientRect().height);
  };

  const trySplitWorkshop = (block, currentItems, budget) => {
    if (block.kind !== 'full') return null;
    const tmp = document.createElement('div');
    tmp.innerHTML = block.html;
    const sec = tmp.querySelector('section.section');
    const table = sec ? sec.querySelector('table.workshop-table') : null;
    if (!sec || !table) return null;

    const tbodies = Array.from(table.querySelectorAll('tbody.ws-group'));
    if (tbodies.length === 0) return null;

    const cg = table.querySelector('colgroup');
    const th = table.querySelector('thead');
    const tf = table.querySelector('tfoot');

    const makeChunk = (selectedTbodies, opts) => {
      const secClone = sec.cloneNode(true);
      if (!opts.includeNotes) {
        const noteEl = secClone.querySelector('.step-note');
        const reworkEl = secClone.querySelector('.rework-box');
        if (noteEl) noteEl.remove();
        if (reworkEl) reworkEl.remove();
      }
      if (opts.isContinuation) {
        const h2 = secClone.querySelector('.section-head h2');
        if (h2 && !h2.textContent.includes('(تابع)')) {
          h2.textContent = h2.textContent + ' (تابع)';
        }
        const startDt = secClone.querySelector('.step-started-date');
        if (startDt) startDt.remove();
        const prog = secClone.querySelector('.head-progress');
        if (prog) prog.remove();
      }

      const tableClone = table.cloneNode(false);
      if (cg) tableClone.appendChild(cg.cloneNode(true));
      if (th) tableClone.appendChild(th.cloneNode(true));
      for (const tb of selectedTbodies) {
        tableClone.appendChild(tb.cloneNode(true));
      }
      if (opts.includeFoot && tf) {
        tableClone.appendChild(tf.cloneNode(true));
      }

      const bodyEl = secClone.querySelector('.section-body');
      bodyEl.innerHTML = '';
      bodyEl.appendChild(tableClone);

      return {
        kind: 'full',
        html: secClone.outerHTML,
        isContinuation: Boolean(opts.isContinuation),
      };
    };

    // 1. Prefer splitting cleanly between size groups
    if (tbodies.length > 1) {
      let bestGroups = 0;
      for (let k = 1; k < tbodies.length; k++) {
        const candidate = makeChunk(tbodies.slice(0, k), {
          includeNotes: !block.isContinuation,
          includeFoot: false,
          isContinuation: Boolean(block.isContinuation),
        });
        if (measureItemsHeight(currentItems.concat([candidate])) <= budget) {
          bestGroups = k;
        } else {
          break;
        }
      }
      if (bestGroups >= 1) {
        return {
          head: makeChunk(tbodies.slice(0, bestGroups), {
            includeNotes: !block.isContinuation,
            includeFoot: false,
            isContinuation: Boolean(block.isContinuation),
          }),
          tail: makeChunk(tbodies.slice(bestGroups), {
            includeNotes: false,
            includeFoot: true,
            isContinuation: true,
          }),
        };
      }
    }

    // 2. If even the first size group doesn't fit completely, split between batch rows (preserving rowspan)
    const firstBody = tbodies[0];
    const batchTrs = Array.from(firstBody.querySelectorAll('tr.ws-batch-row'));
    const origSizeTd = batchTrs.length > 0 ? batchTrs[0].querySelector('td.ws-size-cell') : null;
    if (origSizeTd && batchTrs.length >= 3) {
      let bestRows = 0;
      for (let r = 2; r < batchTrs.length; r++) {
        const partBody = document.createElement('tbody');
        partBody.className = firstBody.className;
        for (let j = 0; j < r; j++) {
          const trClone = batchTrs[j].cloneNode(true);
          if (j === 0) {
            const szCell = trClone.querySelector('td.ws-size-cell');
            if (szCell) szCell.setAttribute('rowspan', String(r));
          }
          partBody.appendChild(trClone);
        }
        const candidate = makeChunk([partBody], {
          includeNotes: !block.isContinuation,
          includeFoot: false,
          isContinuation: Boolean(block.isContinuation),
        });
        if (measureItemsHeight(currentItems.concat([candidate])) <= budget) {
          bestRows = r;
        } else {
          break;
        }
      }

      if (bestRows >= 2) {
        const headBody = document.createElement('tbody');
        headBody.className = firstBody.className;
        for (let j = 0; j < bestRows; j++) {
          const trClone = batchTrs[j].cloneNode(true);
          if (j === 0) {
            const szCell = trClone.querySelector('td.ws-size-cell');
            if (szCell) szCell.setAttribute('rowspan', String(bestRows));
          }
          headBody.appendChild(trClone);
        }

        const contBody = document.createElement('tbody');
        contBody.className = firstBody.className;
        const remainingCount = batchTrs.length - bestRows;
        for (let j = bestRows; j < batchTrs.length; j++) {
          const trClone = batchTrs[j].cloneNode(true);
          if (j === bestRows) {
            const contSizeTd = origSizeTd.cloneNode(true);
            contSizeTd.setAttribute('rowspan', String(remainingCount));
            trClone.insertBefore(contSizeTd, trClone.firstChild);
          }
          contBody.appendChild(trClone);
        }

        return {
          head: makeChunk([headBody], {
            includeNotes: !block.isContinuation,
            includeFoot: false,
            isContinuation: Boolean(block.isContinuation),
          }),
          tail: makeChunk([contBody].concat(tbodies.slice(1)), {
            includeNotes: false,
            includeFoot: true,
            isContinuation: true,
          }),
        };
      }
    }

    return null;
  };

  const rootTop = target.getBoundingClientRect().top;
  const SAFETY_PX = 1;
  const page1Budget = Math.max(200, fullPagePx - rootTop - SAFETY_PX);
  const nextPageBudget = Math.max(200, fullPagePx - SAFETY_PX);

  const pages = [];
  let cursor = 0;
  let pageNum = 0;

  const fillColumn = (budget) => {
    const picked = [];
    while (cursor < blocks.length) {
      const block = blocks[cursor];
      const h = measureItemsHeight(picked.concat([block]));
      if (h <= budget) {
        picked.push(block);
        cursor += 1;
        continue;
      }

      const split = trySplitWorkshop(block, picked, budget);
      if (split) {
        picked.push(split.head);
        blocks[cursor] = split.tail;
        break;
      }

      if (picked.length === 0) {
        picked.push(block);
        cursor += 1;
      }
      break;
    }
    return picked;
  };

  while (cursor < blocks.length) {
    const budget = pageNum === 0 ? page1Budget : nextPageBudget;
    const rightPicked = fillColumn(budget);
    const leftPicked = cursor < blocks.length ? fillColumn(budget) : [];
    pages.push({ right: rightPicked, left: leftPicked, budget });
    pageNum += 1;
  }

  measureOuter.remove();

  target.innerHTML = '';
  pages.forEach((pg, idx) => {
    const layout = document.createElement('div');
    layout.className = 'two-col-layout' + (idx > 0 ? ' page-break' : '');
    if (
      measureItemsHeight(pg.right) <= pg.budget &&
      measureItemsHeight(pg.left) <= pg.budget
    ) {
      layout.style.minHeight = Math.floor(pg.budget) + 'px';
    }

    const colRight = document.createElement('div');
    colRight.className = 'col-stack col-right';
    populateCol(colRight, pg.right);

    const colLeft = document.createElement('div');
    colLeft.className = 'col-stack col-left';
    populateCol(colLeft, pg.left);

    layout.appendChild(colRight);
    layout.appendChild(colLeft);
    target.appendChild(layout);
  });
})()`;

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
            cuttingRecords: { select: { quantity: true, createdAt: true } },
            workshopBatches: {
              include: {
                workshop: { select: { name: true } },
                orderLine: { select: { color: true, size: true } },
                receipts: { orderBy: { createdAt: 'desc' } },
              },
              orderBy: { createdAt: 'desc' },
            },
            ironingRecords: true,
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

    const exportTimestamp = fmtDate(new Date(), true);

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
              supplier: true,
              rolls: true,
              variants: {
                where: { deletedAt: null },
                select: {
                  id: true,
                  color: true,
                  height: true,
                  rolls: true,
                  rollsCount: true,
                  meters: true,
                  weight: true,
                  adjustments: {
                    orderBy: { createdAt: 'asc' },
                    take: 1,
                    select: {
                      rollsCountBefore: true,
                      metersBefore: true,
                      weightBefore: true,
                    },
                  },
                },
              },
            },
          },
          customAttachment: { select: { key: true } },
          breakdowns: {
            include: {
              attachment: { select: { key: true } },
              materialVariant: {
                select: {
                  material: { select: { supplier: true } },
                },
              },
            },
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
        select: {
          orderMaterialId: true,
          accessoryColor: true,
          clothColor: true,
          sourcePool: true,
          sentQty: true,
          processName: true,
          receipts: {
            select: { readyQty: true, needsFixQty: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const fabrics = materials.filter((m) => m.kind === 'FABRIC');
    const fabricsMissingSupplierNames = [
      ...new Set(
        fabrics
          .filter(
            (f) =>
              !f.material?.supplier?.trim() &&
              !f.breakdowns.some((b) =>
                b.materialVariant?.material?.supplier?.trim(),
              ),
          )
          .map((f) => (f.material?.name ?? f.customName ?? '').trim())
          .filter(Boolean),
      ),
    ];

    const activeSupplierByName = new Map<string, string>();
    if (fabricsMissingSupplierNames.length > 0) {
      const matchedActiveFabrics = await this.prisma.material.findMany({
        where: {
          kind: 'FABRIC',
          deletedAt: null,
          supplier: { not: null },
          name: { in: fabricsMissingSupplierNames },
        },
        select: { name: true, supplier: true },
        orderBy: { updatedAt: 'desc' },
      });

      for (const m of matchedActiveFabrics) {
        const key = m.name.trim().toLowerCase();
        const sup = m.supplier?.trim();
        if (sup && !activeSupplierByName.has(key)) {
          activeSupplierByName.set(key, sup);
        }
      }
    }

    const allAccessories = materials.filter(
      (m) => m.kind === 'ACCESSORY' || m.kind === 'ACCESSORY_ASSEMBLY',
    );

    const clothSuppliers = [
      ...new Set(
        fabrics
          .flatMap((f) => {
            const direct = f.material?.supplier?.trim();
            if (direct) return [direct];

            const fromVariants = f.breakdowns
              .map((b) => b.materialVariant?.material?.supplier?.trim() || '')
              .filter(Boolean);
            if (fromVariants.length > 0) return fromVariants;

            const nameKey = (f.material?.name ?? f.customName ?? '')
              .trim()
              .toLowerCase();
            const fallback = activeSupplierByName.get(nameKey);
            return fallback ? [fallback] : [];
          })
          .filter(Boolean),
      ),
    ].join('، ');

    const orderFabricColors = new Set(
      fabrics
        .flatMap((f) =>
          f.breakdowns.map((b) => (b.color ?? '').trim().toLowerCase()),
        )
        .filter(Boolean),
    );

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
      orderMaterialId: string;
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
      const accessoryNote = stripStatusEditPhrase(om.note) || null;

      if (om.breakdowns.length === 0) {
        const accColor = om.customColor?.trim() || 'افتراضي';
        const k = prepKey(om.id, accColor, '');
        prepSeedMap.set(k, {
          key: k,
          orderMaterialId: om.id,
          accessoryName,
          unit: om.unit,
          qtyPerPiece: null,
          accessoryColor: accColor,
          clothColor: null,
          neededQty: round3(Number(om.quantity || 0)),
          note: accessoryNote,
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
                orderMaterialId: om.id,
                accessoryName,
                unit: om.unit,
                qtyPerPiece: perPiece,
                accessoryColor: accColor,
                clothColor: cleanCloth,
                neededQty: needed,
                note: accessoryNote,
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
              orderMaterialId: om.id,
              accessoryName,
              unit: om.unit,
              qtyPerPiece: perPiece,
              accessoryColor: accColor,
              clothColor: null,
              neededQty: needed,
              note: accessoryNote,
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

    const allPrepItems = [...prepSeedMap.values()]
      .map((seed) => {
        const itemRecords = prepRecordsByKey.get(seed.key) ?? [];
        const itemBatches = prepBatchesByKey.get(seed.key) ?? [];
        const hasItemActivity =
          itemRecords.length > 0 || itemBatches.length > 0;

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

        const convertsToPieces =
          isMeterUnit(seed.unit) &&
          seed.qtyPerPiece != null &&
          seed.qtyPerPiece > 0;
        const meterDivisor = convertsToPieces ? seed.qtyPerPiece! : 1;

        const processes = [
          ...new Set([
            ...itemBatches
              .map((b) => stripStatusEditPhrase(b.processName))
              .filter(Boolean),
            ...itemRecords
              .map((r) => stripStatusEditPhrase(r.processName))
              .filter(Boolean),
          ]),
        ];

        return {
          ...seed,
          displayUnit: convertsToPieces ? 'قطعة' : seed.unit,
          neededQty: round3(seed.neededQty / meterDivisor),
          notSentQty: round3(rawNotSent / meterDivisor),
          inPrepQty: round3(rawInPrep / meterDivisor),
          readyQty: round3(rawReady / meterDivisor),
          needsFixQty: round3(rawNeedsFix / meterDivisor),
          processes,
          hasItemActivity,
        };
      })
      .filter((it) => {
        if (!it.clothColor || orderFabricColors.size === 0) return true;
        return (
          orderFabricColors.has(it.clothColor.trim().toLowerCase()) ||
          it.hasItemActivity
        );
      });

    const prepTotals = {
      neededQty: round3(allPrepItems.reduce((s, i) => s + i.neededQty, 0)),
      inPrepQty: round3(allPrepItems.reduce((s, i) => s + i.inPrepQty, 0)),
      readyQty: round3(allPrepItems.reduce((s, i) => s + i.readyQty, 0)),
      needsFixQty: round3(allPrepItems.reduce((s, i) => s + i.needsFixQty, 0)),
    };

    const pendingPrepItems = allPrepItems.filter(
      (it) =>
        !(
          it.neededQty > 0 &&
          it.readyQty >= it.neededQty - 0.001 &&
          it.inPrepQty <= 0.001 &&
          it.needsFixQty <= 0.001 &&
          it.notSentQty <= 0.001
        ),
    );
    const donePrepItems = allPrepItems.filter((it) =>
      pendingPrepItems.every((p) => p.key !== it.key),
    );
    const hiddenDonePrepCount = donePrepItems.length;

    const donePrepByMaterial = new Map<
      string,
      { name: string; unit: string; totalQty: number; count: number }
    >();
    for (const it of donePrepItems) {
      const cur = donePrepByMaterial.get(it.orderMaterialId) ?? {
        name: it.accessoryName,
        unit: it.displayUnit,
        totalQty: 0,
        count: 0,
      };
      cur.totalQty = round3(cur.totalQty + it.readyQty);
      cur.count += 1;
      donePrepByMaterial.set(it.orderMaterialId, cur);
    }
    const donePrepSummary = [...donePrepByMaterial.values()];

    const pendingPrepTotals = {
      neededQty: round3(pendingPrepItems.reduce((s, i) => s + i.neededQty, 0)),
      inPrepQty: round3(pendingPrepItems.reduce((s, i) => s + i.inPrepQty, 0)),
      readyQty: round3(pendingPrepItems.reduce((s, i) => s + i.readyQty, 0)),
      needsFixQty: round3(
        pendingPrepItems.reduce((s, i) => s + i.needsFixQty, 0),
      ),
    };

    const parseStoredRolls = (raw: unknown): number[] => {
      if (!Array.isArray(raw)) return [];
      return raw
        .map((r) => round3(Number(r)))
        .filter((r) => Number.isFinite(r) && r > 0);
    };

    const getVariantRollInfo = (
      matVariants:
        | Array<{
            id: string;
            color: string;
            height?: unknown;
            rolls: unknown;
            rollsCount: unknown;
            meters?: unknown;
            weight?: unknown;
            adjustments?: Array<{
              rollsCountBefore: unknown;
              metersBefore: unknown;
              weightBefore: unknown;
            }>;
          }>
        | undefined,
      color: string,
      variantId?: string | null,
      unit?: string | null,
    ): RollInfo | null => {
      if (!matVariants?.length) return null;
      const matched =
        (variantId ? matVariants.find((v) => v.id === variantId) : null) ??
        matVariants.find(
          (v) => v.color.trim().toLowerCase() === color.trim().toLowerCase(),
        );
      if (!matched) return null;

      const unitLabel = formatRollUnit(unit);
      const firstAdj = matched.adjustments?.[0] ?? null;

      const originalRolls = parseStoredRolls(matched.rolls);
      const rollsSum =
        originalRolls.length > 0
          ? round3(originalRolls.reduce((sum, r) => sum + r, 0))
          : null;

      const rollsCount =
        firstAdj?.rollsCountBefore != null &&
        Number.isFinite(Number(firstAdj.rollsCountBefore))
          ? Math.max(0, round3(Number(firstAdj.rollsCountBefore)))
          : originalRolls.length > 0
            ? originalRolls.length
            : matched.rollsCount != null &&
                Number.isFinite(Number(matched.rollsCount))
              ? Math.max(0, round3(Number(matched.rollsCount)))
              : null;

      const weight =
        firstAdj?.weightBefore != null &&
        Number.isFinite(Number(firstAdj.weightBefore))
          ? Math.max(0, round3(Number(firstAdj.weightBefore)))
          : unitLabel === 'كيلو' && rollsSum !== null
            ? rollsSum
            : matched.weight != null && Number.isFinite(Number(matched.weight))
              ? Math.max(0, round3(Number(matched.weight)))
              : null;

      const meters =
        firstAdj?.metersBefore != null &&
        Number.isFinite(Number(firstAdj.metersBefore))
          ? Math.max(0, round3(Number(firstAdj.metersBefore)))
          : unitLabel === 'متر' && rollsSum !== null
            ? rollsSum
            : matched.meters != null && Number.isFinite(Number(matched.meters))
              ? Math.max(0, round3(Number(matched.meters)))
              : null;

      const variantHeight =
        matched.height != null &&
        Number.isFinite(Number(matched.height)) &&
        Number(matched.height) > 0
          ? round3(Number(matched.height))
          : null;

      if (
        originalRolls.length === 0 &&
        rollsCount === null &&
        weight === null &&
        meters === null &&
        variantHeight === null
      ) {
        return null;
      }

      const rollsCellText = rollsCount !== null ? fmtNum(rollsCount) : '—';
      const weightCellText = weight !== null ? fmtNum(weight) : '—';

      return {
        key: matched.id,
        originalRolls,
        rollsCount,
        weight,
        meters,
        variantHeight,
        unitLabel,
        rollsCellText,
        weightCellText,
      };
    };

    const [patternAttachments, sampleLinks] = await Promise.all([
      order.patterns.length
        ? this.prisma.patternAttachment.findMany({
            where: {
              patternId: { in: order.patterns.map((p) => p.id) },
              attachment: { deletedAt: null },
            },
            include: { attachment: true },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
      order.samples.length
        ? this.prisma.sampleAttachment.findMany({
            where: {
              sampleId: { in: order.samples.map((s) => s.id) },
              attachment: { deletedAt: null },
            },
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

    const patternById = new Map(order.patterns.map((p) => [p.id, p]));
    const patternPhotoMap = new Map<string, PatternPhotoMeta[]>();
    for (const l of patternAttachments) {
      const fileName =
        l.attachment?.key?.split('/').pop() || l.attachmentId || '';
      const lower = fileName.toLowerCase();
      if (lower.endsWith('.plt') || lower.endsWith('.zip')) continue;
      const uri = l.attachment?.key
        ? uriByKey.get(l.attachment.key)
        : undefined;
      if (!uri) continue;
      const parentPattern = patternById.get(l.patternId);
      const arr = patternPhotoMap.get(l.patternId) ?? [];
      arr.push(
        extractPatternAttachmentMeta(
          uri,
          l.note,
          parentPattern?.spreadingLocation ?? null,
        ),
      );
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

    const patternPhotosHtml = (photos: PatternPhotoMeta[]) => {
      if (photos.length === 0) return '';
      return `<div class="pattern-photo-flex">${photos
        .map(
          (ph) => `<div class="pattern-photo-card">
            <div class="pattern-photo-thumb"><img src="${ph.uri}" alt="" /></div>
            ${ph.extraNote ? `<div class="pattern-photo-specs"><div class="pp-spec-note">${esc(ph.extraNote)}</div></div>` : ''}
          </div>`,
        )
        .join('')}</div>`;
    };

    const allBatches = order.lines.flatMap((l) => l.workshopBatches);
    const doneSteps = order.steps.filter(
      (s) => s.status === OrderStepStatus.DONE,
    ).length;

    const lineStats = order.lines.map((l) => {
      const cutQty = l.cuttingRecords.reduce((a, r) => a + r.quantity, 0);
      const latestCutMs =
        cutQty > 0
          ? l.cuttingRecords
              .filter((r) => r.quantity > 0)
              .reduce<number | null>((max, r) => {
                const ts = new Date(r.createdAt).getTime();
                if (Number.isNaN(ts)) return max;
                return max === null || ts > max ? ts : max;
              }, null)
          : null;
      const lastCutDate =
        latestCutMs !== null ? fmtDate(new Date(latestCutMs)) : '—';

      const workshopReceived = l.workshopBatches.reduce(
        (a, b) => a + b.receipts.reduce((x, r) => x + r.quantity, 0),
        0,
      );

      let ironOnlyQty = 0;
      let packagingQty = 0;
      for (const r of l.ironingRecords) {
        if (isPackagingRecord(r as unknown as Record<string, unknown>)) {
          packagingQty += r.quantity;
        } else {
          ironOnlyQty += r.quantity;
        }
      }
      const ironedQty = ironOnlyQty;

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
        latestCutMs,
        lastCutDate,
        remainingToCut: Math.max(0, l.orderedQty - cutQty),
        workshopReceived,
        ironedQty,
        packagingQty,
        remainingToIron: Math.max(0, l.orderedQty - ironedQty),
        remainingToPack: Math.max(0, l.orderedQty - packagingQty),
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
    const totalWorkshopRem = allBatches.reduce((s, b) => {
      const rec = b.receipts.reduce((x, r) => x + r.quantity, 0);
      return s + Math.max(0, b.sentQty - rec);
    }, 0);
    const totalIroned = lineStats.reduce((s, l) => s + l.ironedQty, 0);
    const totalPackaged = lineStats.reduce((s, l) => s + l.packagingQty, 0);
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
        status === OrderStepStatus.NOT_STARTED ||
        status === OrderStepStatus.DONE
      ) {
        return null;
      }

      switch (stepType) {
        case OrderStepType.PATTERN:
          return {
            done: 0,
            remaining: 1,
            total: 1,
            extra: `${order.patterns.length} باترون`,
          };
        case OrderStepType.SAMPLE: {
          const approved = order.samples.filter(
            (s) => s.status === 'APPROVED',
          ).length;
          return {
            done: 0,
            remaining: 1,
            total: 1,
            extra: `${order.samples.length} محاولة (${approved} مقبولة)`,
          };
        }
        case OrderStepType.CLOTH:
          return {
            done: 0,
            remaining: 1,
            total: 1,
            extra: `${fabrics.length} صنف`,
          };
        case OrderStepType.ACCESSORIES: {
          if (prepTotals.neededQty > 0) {
            return {
              done: prepTotals.readyQty,
              remaining: Math.max(
                0,
                round3(prepTotals.neededQty - prepTotals.readyQty),
              ),
              total: prepTotals.neededQty,
              unit: 'قطعة',
            };
          }
          const distinctAccCount = new Set(
            allPrepItems.map((it) => it.orderMaterialId),
          ).size;
          return {
            done: 0,
            remaining: 1,
            total: 1,
            extra: `${distinctAccCount} صنف`,
          };
        }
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
            extra: `لديه ${totalWorkshopRem}`,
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

    const stepBlocks: ColumnBlock[] = [];

    order.steps.forEach((step, idx) => {
      const stageHolds = order.holds.filter((h) => h.stage === step.type);
      const hasNoteOrHolds =
        Boolean(step.note?.trim()) || stageHolds.length > 0;

      let body = '';
      let emptyMessage: string | null = null;
      let trailingBlock: ColumnBlock | null = null;

      if (step.status === OrderStepStatus.SKIPPED) {
        emptyMessage = 'متجاوزة';
      } else if (step.type === OrderStepType.PATTERN) {
        if (order.patterns.length === 0) {
          emptyMessage = 'لا توجد باترونات';
        } else {
          const cardsHtml = order.patterns
            .map((p) => {
              const files = patternFilesByPatternId.get(p.id) ?? [];
              const filesHtml = files
                .map(
                  (f) =>
                    `<div class="file-line">📎 <b>${esc(f.fileName)}</b>${
                      f.note
                        ? ` — <span class="note-inline">${esc(f.note)}</span>`
                        : ''
                    }</div>`,
                )
                .join('');
              const photos = patternPhotoMap.get(p.id) ?? [];

              const lengthVal =
                fmtOptNum(p.length) ??
                photos.find((ph) => ph.length)?.length ??
                null;
              const widthVal =
                fmtOptNum(p.width) ??
                photos.find((ph) => ph.width)?.width ??
                null;
              const sizeVal =
                p.size?.trim() || photos.find((ph) => ph.size)?.size || null;
              const spreadingLocVal =
                p.spreadingLocation?.trim() ||
                photos.find((ph) => ph.spreadingLocation)?.spreadingLocation ||
                null;
              const spreadingDateVal = p.spreadingDate
                ? fmtDate(p.spreadingDate)
                : null;

              return `<div class="subcard pattern-version-card">
                <div class="subcard-head">
                  <strong>نسخة #${p.versionNum}</strong>
                  ${p.designerName?.trim() ? `<span class="note-inline">${esc(p.designerName.trim())}</span>` : ''}
                </div>

                <div class="pattern-dims-grid">
                  <div class="pdim-cell">
                    <span class="pdim-label">القياس</span>
                    <span class="pdim-val">${esc(sizeVal || '—')}</span>
                  </div>
                  <div class="pdim-cell">
                    <span class="pdim-label">الطول</span>
                    <span class="pdim-val">${esc(lengthVal || '—')}</span>
                  </div>
                  <div class="pdim-cell">
                    <span class="pdim-label">العرض</span>
                    <span class="pdim-val">${esc(widthVal || '—')}</span>
                  </div>
                </div>

                ${
                  spreadingLocVal || spreadingDateVal
                    ? `<div class="pattern-extra-meta">
                        ${spreadingLocVal ? `<div class="pp-spec-row"><span class="pp-spec-label">مكان المد:</span> <span class="pp-spec-val">${esc(spreadingLocVal)}</span></div>` : ''}
                        ${spreadingDateVal ? `<div class="pp-spec-row"><span class="pp-spec-label">تاريخ المد:</span> <span class="pp-spec-val">${esc(spreadingDateVal)}</span></div>` : ''}
                      </div>`
                    : ''
                }

                ${p.note?.trim() ? `<div class="note-line"><b>ملاحظة:</b> ${esc(p.note.trim())}</div>` : ''}
                ${filesHtml ? `<div class="files-block">${filesHtml}</div>` : ''}
                ${patternPhotosHtml(photos)}
              </div>`;
            })
            .join('');
          body = `<div class="pattern-versions-grid${order.patterns.length > 1 ? ' multi' : ''}">${cardsHtml}</div>`;
        }
      } else if (step.type === OrderStepType.SAMPLE) {
        if (order.samples.length === 0) {
          emptyMessage = 'لا توجد محاولات مساطر';
        } else {
          body = order.samples
            .map((s) => {
              const imgs = samplePhotoMap.get(s.id) ?? [];
              const sampleWorker =
                s.performedBy?.trim() || s.createdBy?.fullName?.trim() || '';
              const statusLabel = SAMPLE_STATUS_AR[s.status] ?? s.status;

              return `<div class="subcard">
                <div class="subcard-head">
                  <strong>محاولة #${s.attemptNum}${sampleWorker ? ` · <span class="note-inline">${esc(sampleWorker)}</span>` : ''}</strong>
                  <span class="pill ${sampleStatusPillClass(s.status)}">${esc(statusLabel)}</span>
                </div>
                ${s.note ? `<div class="note-line"><b>ملاحظة:</b> ${esc(s.note)}</div>` : ''}
                ${s.decisionNote ? `<div class="note-line"><b>الزبون:</b> ${esc(s.decisionNote)}</div>` : ''}
                ${photoGridHtml(imgs)}
              </div>`;
            })
            .join('');
        }
      } else if (step.type === OrderStepType.CLOTH) {
        if (fabrics.length === 0) {
          emptyMessage = 'لا توجد أقمشة';
        } else {
          // Removed thumbnail and "84 متر" header line; fabric type & source appear in step title
          body = fabrics
            .map((f) => {
              const fabricUnit = f.material?.unit ?? f.unit;
              const rollUnitLabel = formatRollUnit(fabricUnit);

              const totalBd = f.breakdowns.reduce(
                (sum, b) => sum + Number(b.quantity || 0),
                0,
              );

              const matRolls = parseStoredRolls(f.material?.rolls);
              const matRollsTotal = round3(
                matRolls.reduce((sum, r) => sum + r, 0),
              );
              const hasVariantRollData = (f.material?.variants ?? []).some(
                (v) =>
                  parseStoredRolls(v.rolls).length > 0 ||
                  v.rollsCount != null ||
                  v.weight != null ||
                  v.meters != null ||
                  v.height != null ||
                  (v.adjustments?.length ?? 0) > 0,
              );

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

              let hasAnyRollCount = false;
              let totalRollsCount = 0;
              let hasAnyWeight = false;
              let totalWeight = 0;
              let hasAnyMeters = false;
              let totalMeters = 0;
              const seenRollKeys = new Set<string>();

              const registerRollInfo = (info: RollInfo | null) => {
                if (!info || seenRollKeys.has(info.key)) return;
                seenRollKeys.add(info.key);
                if (info.rollsCount !== null) {
                  hasAnyRollCount = true;
                  totalRollsCount = round3(totalRollsCount + info.rollsCount);
                }
                if (info.weight !== null) {
                  hasAnyWeight = true;
                  totalWeight = round3(totalWeight + info.weight);
                }
                if (info.meters !== null) {
                  hasAnyMeters = true;
                  totalMeters = round3(totalMeters + info.meters);
                }
              };

              const resolveGroupLengthText = (
                group: typeof f.breakdowns,
                rollInfo: RollInfo | null,
              ): string => {
                const bdHeights = [
                  ...new Set(
                    group
                      .map((b) =>
                        b.height != null && Number(b.height) > 0
                          ? round3(Number(b.height))
                          : null,
                      )
                      .filter((v): v is number => v !== null),
                  ),
                ];
                if (bdHeights.length > 0) {
                  return bdHeights.map((v) => fmtNum(v)).join('/');
                }
                if (rollInfo?.variantHeight != null) {
                  return fmtNum(rollInfo.variantHeight);
                }
                if (rollInfo?.meters != null) {
                  return fmtNum(rollInfo.meters);
                }
                return '—';
              };

              const buildFootRollCount = () => {
                if (hasAnyRollCount) return fmtNum(totalRollsCount);
                if (!hasVariantRollData && matRolls.length > 0) {
                  return fmtNum(matRolls.length);
                }
                return '—';
              };

              const buildFootWeight = () => {
                if (hasAnyWeight) return fmtNum(totalWeight);
                if (
                  !hasVariantRollData &&
                  rollUnitLabel === 'كيلو' &&
                  matRolls.length > 0
                ) {
                  return fmtNum(matRollsTotal);
                }
                return '—';
              };

              const buildFootLength = () => {
                if (hasAnyMeters) return fmtNum(totalMeters);
                if (
                  !hasVariantRollData &&
                  rollUnitLabel === 'متر' &&
                  matRolls.length > 0
                ) {
                  return fmtNum(matRollsTotal);
                }
                return '—';
              };

              let tableHtml = '';
              if (f.breakdowns.length > 0) {
                const groups = [...groupedByColor.values()];
                const rollInfos = groups.map((group) => {
                  const first = group[0];
                  const info = getVariantRollInfo(
                    f.material?.variants,
                    first.color,
                    first.materialVariantId,
                    fabricUnit,
                  );
                  registerRollInfo(info);
                  return info;
                });

                const footRollCount = buildFootRollCount();
                const footWeight = buildFootWeight();
                const footLength = buildFootLength();

                if (useMatrix) {
                  const colTotals = new Map<string, number>();
                  for (const sz of sizes) colTotals.set(sz, 0);

                  const matrixRows = groups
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

                      const rollInfo = rollInfos[groupIdx];
                      const lengthText = resolveGroupLengthText(
                        group,
                        rollInfo,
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
                        <td class="num rolls-cell">${esc(rollInfo?.rollsCellText ?? '—')}</td>
                        <td class="num weight-cell">${esc(rollInfo?.weightCellText ?? '—')}</td>
                        <td class="num weight-cell">${esc(lengthText)}</td>
                      </tr>`;
                    })
                    .join('');

                  const tightCls = sizes.length >= 3 ? ' tight-matrix' : '';
                  tableHtml = `<table class="grouped-table compact-table${tightCls}">
                    <thead>
                      <tr>
                        <th>اللون</th>
                        ${sizes.map((sz) => `<th class="num">${esc(sz)}</th>`).join('')}
                        <th class="num">مجموع</th>
                        <th class="num">رول</th>
                        <th class="num">الوزن</th>
                        <th class="num">الطول</th>
                      </tr>
                    </thead>
                    <tbody>${matrixRows}</tbody>
                    <tfoot>
                      <tr>
                        <td>المجموع</td>
                        ${sizes.map((sz) => `<td class="num">${fmtNum(colTotals.get(sz) ?? 0)}</td>`).join('')}
                        <td class="num">${fmtNum(totalBd)}</td>
                        <td class="num rolls-cell">${esc(footRollCount)}</td>
                        <td class="num weight-cell">${esc(footWeight)}</td>
                        <td class="num weight-cell">${esc(footLength)}</td>
                      </tr>
                    </tfoot>
                  </table>`;
                } else {
                  const rowsHtml = groups
                    .map((group, groupIdx) => {
                      const rowClass =
                        groupIdx % 2 === 0 ? ' class="color-group-alt"' : '';
                      const rollInfo = rollInfos[groupIdx];
                      const lengthText = resolveGroupLengthText(
                        group,
                        rollInfo,
                      );

                      return group
                        .map(
                          (b, rIdx) => `<tr${rowClass}>
                            <td class="color-cell">${esc(b.color)}</td>
                            <td class="num">${esc(b.size || '—')}</td>
                            <td class="num"><b>${fmtNum(b.quantity)}</b></td>
                            ${
                              rIdx === 0
                                ? `<td class="num rolls-cell" rowspan="${group.length}">${esc(rollInfo?.rollsCellText ?? '—')}</td>
                                   <td class="num weight-cell" rowspan="${group.length}">${esc(rollInfo?.weightCellText ?? '—')}</td>
                                   <td class="num weight-cell" rowspan="${group.length}">${esc(lengthText)}</td>`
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
                        <th class="num">الوزن</th>
                        <th class="num">الطول</th>
                      </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                    <tfoot>
                      <tr>
                        <td colspan="2">المجموع</td>
                        <td class="num">${fmtNum(totalBd)}</td>
                        <td class="num rolls-cell">${esc(footRollCount)}</td>
                        <td class="num weight-cell">${esc(footWeight)}</td>
                        <td class="num weight-cell">${esc(footLength)}</td>
                      </tr>
                    </tfoot>
                  </table>`;
                }
              }

              return tableHtml;
            })
            .filter(Boolean)
            .join('');
        }
      } else if (step.type === OrderStepType.ACCESSORIES) {
        const doneSummaryHtml =
          donePrepSummary.length > 0
            ? `<div class="acc-done-summary">
                <span class="acc-done-title">✓ مكتمل (${hiddenDonePrepCount}):</span>
                ${donePrepSummary
                  .map(
                    (d) =>
                      `<span class="acc-done-chip">${esc(d.name)} <b>${fmtNum(d.totalQty)}</b> ${esc(d.unit)}</span>`,
                  )
                  .join('')}
              </div>`
            : '';

        if (allPrepItems.length === 0) {
          emptyMessage =
            fabrics.length === 0
              ? 'أضف القماش لعرض الإكسسوارات'
              : 'لا توجد إكسسوارات مرتبطة';
        } else if (pendingPrepItems.length === 0) {
          body = `<div class="subcard all-done-box">✓ تم تجهيز جميع الإكسسوارات (${fmtNum(prepTotals.readyQty)}/${fmtNum(prepTotals.neededQty)})</div>${doneSummaryHtml}`;
        } else {
          const showNeedsFix = pendingPrepTotals.needsFixQty > 0;
          const colSpan = showNeedsFix ? 5 : 4;

          const byMaterial = new Map<string, typeof pendingPrepItems>();
          for (const it of pendingPrepItems) {
            const list = byMaterial.get(it.orderMaterialId) ?? [];
            list.push(it);
            byMaterial.set(it.orderMaterialId, list);
          }

          const groupedAccRows = [...byMaterial.entries()]
            .map(([omId, group]) => {
              const first = group[0];
              const thumbUri = materialFirstPhotoMap.get(omId);
              const groupNeeded = round3(
                group.reduce((s, r) => s + r.neededQty, 0),
              );

              const headRow = `<tr class="acc-group-head">
                <td colspan="${colSpan}">
                  <div class="acc-group-bar">
                    <span class="acc-group-title">
                      ${thumbUri ? `<img class="acc-mini-thumb" src="${thumbUri}" alt="" />` : ''}
                      <b>${esc(first.accessoryName)}</b>
                      ${first.note ? `<span class="cell-sub">· ${esc(first.note)}</span>` : ''}
                    </span>
                    <span class="acc-group-meta">${fmtNum(groupNeeded)} ${esc(first.displayUnit)}</span>
                  </div>
                </td>
              </tr>`;

              const itemRows = group
                .map((it, rIdx) => {
                  const rowCls =
                    rIdx % 2 === 0 ? ' class="color-group-alt"' : '';
                  const label = `${esc(it.accessoryColor)}${it.clothColor ? ` <span class="note-inline">(${esc(it.clothColor)})</span>` : ''}${it.processes.length ? ` <span class="cell-sub">· ${esc(it.processes.join('، '))}</span>` : ''}`;
                  return `<tr${rowCls}>
                    <td class="acc-item-cell">${label}</td>
                    <td class="num"><b>${fmtNum(it.neededQty)}</b></td>
                    <td class="num ${it.inPrepQty > 0 ? 'num-wn' : ''}">${fmtNum(it.inPrepQty)}</td>
                    <td class="num num-ok">${fmtNum(it.readyQty)}</td>
                    ${showNeedsFix ? `<td class="num ${it.needsFixQty > 0 ? 'num-bad' : ''}">${fmtNum(it.needsFixQty)}</td>` : ''}
                  </tr>`;
                })
                .join('');

              return `${headRow}${itemRows}`;
            })
            .join('');

          // Removed "ملخص التجهيز" and "مرسل / جاهز" chips from above the table
          body = `<table class="grouped-table compact-table">
              <thead>
                <tr>
                  <th>اللون · القماش</th>
                  <th class="num">مطلوب</th>
                  <th class="num">مرسل</th>
                  <th class="num">جاهز</th>
                  ${showNeedsFix ? '<th class="num">تعديل</th>' : ''}
                </tr>
              </thead>
              <tbody>${groupedAccRows}</tbody>
              <tfoot>
                <tr>
                  <td>${hiddenDonePrepCount > 0 ? 'المتبقي' : 'الإجمالي'}</td>
                  <td class="num">${fmtNum(pendingPrepTotals.neededQty)}</td>
                  <td class="num">${fmtNum(pendingPrepTotals.inPrepQty)}</td>
                  <td class="num">${fmtNum(pendingPrepTotals.readyQty)}</td>
                  ${showNeedsFix ? `<td class="num">${fmtNum(pendingPrepTotals.needsFixQty)}</td>` : ''}
                </tr>
              </tfoot>
            </table>
            ${doneSummaryHtml}`;
        }
      } else if (step.type === OrderStepType.CUTTING) {
        if (totalCut === 0) {
          emptyMessage = lineStats.length
            ? 'لم يتم تسجيل قص بعد'
            : 'لا توجد بنود إنتاج';
        } else {
          const mat = renderProductionMatrix(
            lineStats,
            (l) => ({
              done: l.cutQty,
              bad: l.openHoldQty,
              badTag: '!',
            }),
            {
              header: 'التاريخ',
              cellForGroup: (group) => {
                const maxTs = group.reduce<number | null>((max, g) => {
                  if (g.latestCutMs === null) return max;
                  return max === null || g.latestCutMs > max
                    ? g.latestCutMs
                    : max;
                }, null);
                return maxTs !== null ? fmtDate(new Date(maxTs)) : '—';
              },
              footer: '—',
            },
          );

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
                    <th class="num">التاريخ</th>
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
                        <td class="num date-cell">${esc(l.lastCutDate)}</td>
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
                    <td class="num">—</td>
                  </tr>
                </tfoot>
              </table>`;
          }
        }
      } else if (step.type === OrderStepType.WORKSHOP) {
        if (allBatches.length === 0) {
          emptyMessage = 'لا توجد دفعات مشاغل';
        } else {
          const bySize = new Map<
            string,
            { label: string; batches: typeof allBatches }
          >();

          for (const b of allBatches) {
            const label = (b.orderLine.size ?? '').trim() || '—';
            const key = label.toUpperCase();
            const group = bySize.get(key) ?? { label, batches: [] };
            group.batches.push(b);
            bySize.set(key, group);
          }

          const sortedSizeKeys = sortSizes([...bySize.keys()]);

          // Size in its own merged rowspan column, alternating row shade per size,
          // and date column placed directly after المشغل
          const groupedBodiesHtml = sortedSizeKeys
            .map((key, groupIdx) => {
              const group = bySize.get(key)!;
              const sortedBatches = [...group.batches].sort(
                (a, b) =>
                  a.orderLine.color.localeCompare(b.orderLine.color, 'ar') ||
                  new Date(b.createdAt).getTime() -
                    new Date(a.createdAt).getTime(),
              );

              const isAltGroup = groupIdx % 2 === 1;
              const rowCls = isAltGroup
                ? 'ws-batch-row color-group-alt'
                : 'ws-batch-row';
              const sizeCellCls = isAltGroup
                ? 'num ws-size-cell ws-size-cell-alt'
                : 'num ws-size-cell';

              const itemRows = sortedBatches
                .map((b, rIdx) => {
                  const rec = b.receipts.reduce((s, r) => s + r.quantity, 0);
                  const rem = Math.max(0, b.sentQty - rec);
                  const receiptDates = [
                    ...new Set(b.receipts.map((r) => fmtDate(r.createdAt))),
                  ];
                  const deliveryDate =
                    receiptDates.length > 0 ? receiptDates.join('، ') : '—';
                  return `<tr class="${rowCls}">
                    ${
                      rIdx === 0
                        ? `<td class="${sizeCellCls}" rowspan="${sortedBatches.length}">${esc(group.label)}</td>`
                        : ''
                    }
                    <td class="ws-name-cell"><b>${esc(b.workshop.name)}</b>${b.note?.trim() ? ` <span class="cell-sub">· ${esc(b.note.trim())}</span>` : ''}</td>
                    <td class="num date-cell">${deliveryDate}</td>
                    <td class="ws-color-cell">${esc(b.orderLine.color)}</td>
                    <td class="num ${rem > 0 ? 'num-wn' : ''}">${rem}</td>
                    <td class="num num-ok">${rec}</td>
                  </tr>`;
                })
                .join('');

              return `<tbody class="ws-group">${itemRows}</tbody>`;
            })
            .join('');

          body = `<table class="grouped-table compact-table workshop-table">
              <colgroup>
                <col style="width:10%" />
                <col style="width:28%" />
                <col style="width:18%" />
                <col style="width:20%" />
                <col style="width:12%" />
                <col style="width:12%" />
              </colgroup>
              <thead>
                <tr>
                  <th class="num">المقاس</th>
                  <th>المشغل</th>
                  <th class="num">التاريخ</th>
                  <th>اللون</th>
                  <th class="num">لديه</th>
                  <th class="num">جاهز</th>
                </tr>
              </thead>
              ${groupedBodiesHtml}
              <tfoot>
                <tr>
                  <td colspan="4">الإجمالي</td>
                  <td class="num">${totalWorkshopRem}</td>
                  <td class="num">${totalWorkshopRec}</td>
                </tr>
              </tfoot>
            </table>`;

          // Standalone "ملخص إنجاز الخياطة" block with flush (non-outdented) header
          const workshopSummaryMap = new Map<
            string,
            {
              workshopName: string;
              remTotal: number;
              recTotal: number;
              sentTotal: number;
            }
          >();
          for (const b of allBatches) {
            const key = b.workshopId || b.workshop.name;
            const rec = b.receipts.reduce((s, r) => s + r.quantity, 0);
            const rem = Math.max(0, b.sentQty - rec);
            const cur = workshopSummaryMap.get(key) ?? {
              workshopName: b.workshop.name,
              remTotal: 0,
              recTotal: 0,
              sentTotal: 0,
            };
            cur.remTotal += rem;
            cur.recTotal += rec;
            cur.sentTotal += b.sentQty;
            workshopSummaryMap.set(key, cur);
          }
          const workshopSummaries = [...workshopSummaryMap.values()].sort(
            (a, b) =>
              b.sentTotal - a.sentTotal ||
              a.workshopName.localeCompare(b.workshopName, 'ar'),
          );

          if (workshopSummaries.length > 0) {
            trailingBlock = {
              kind: 'full',
              html: `<section class="section ws-summary-section">
                <div class="section-head">
                  <div class="head-title-group">
                    <h2>ملخص إنجاز الخياطة</h2>
                  </div>
                </div>
                <div class="section-body">
                  <table class="grouped-table compact-table workshop-summary-table">
                    <colgroup>
                      <col style="width:52%" />
                      <col style="width:16%" />
                      <col style="width:16%" />
                      <col style="width:16%" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>المشغل</th>
                        <th class="num">لديه</th>
                        <th class="num">جاهز</th>
                        <th class="num">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${workshopSummaries
                        .map(
                          (ws, i) =>
                            `<tr${i % 2 === 1 ? ' class="color-group-alt"' : ''}>
                              <td class="single-cell"><b>${esc(ws.workshopName)}</b></td>
                              <td class="num ${ws.remTotal > 0 ? 'num-wn' : ''}">${ws.remTotal}</td>
                              <td class="num num-ok">${ws.recTotal}</td>
                              <td class="num"><b>${ws.sentTotal}</b></td>
                            </tr>`,
                        )
                        .join('')}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>الإجمالي الكلي</td>
                        <td class="num">${totalWorkshopRem}</td>
                        <td class="num">${totalWorkshopRec}</td>
                        <td class="num">${totalWorkshopSent}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>`,
            };
          }
        }
      } else if (step.type === OrderStepType.IRONING) {
        const openFromWorkshop = totalWorkshopRec > 0;
        if (totalIroned === 0 && totalPackaged === 0 && !openFromWorkshop) {
          emptyMessage = 'لم يتم تسجيل كوي و امبلاج بعد';
        } else {
          const bySize = new Map<
            string,
            { label: string; lines: typeof lineStats }
          >();

          for (const l of lineStats) {
            const label = (l.size ?? '').trim() || '—';
            const key = label.toUpperCase();
            const group = bySize.get(key) ?? { label, lines: [] };
            group.lines.push(l);
            bySize.set(key, group);
          }

          const sortedSizeKeys = sortSizes([...bySize.keys()]);

          const buildStageTable = (opts: {
            prevHeader: string;
            doneHeader: string;
            getPrev: (l: (typeof lineStats)[number]) => number;
            getDone: (l: (typeof lineStats)[number]) => number;
            getRem: (l: (typeof lineStats)[number]) => number;
            totalPrev: number;
            totalDone: number;
          }) => {
            const bodiesHtml = sortedSizeKeys
              .map((key, groupIdx) => {
                const group = bySize.get(key)!;
                const sortedLines = [...group.lines].sort((a, b) =>
                  a.color.localeCompare(b.color, 'ar'),
                );

                const isAltGroup = groupIdx % 2 === 1;
                const rowCls = isAltGroup ? ' class="color-group-alt"' : '';
                const sizeCellCls = isAltGroup
                  ? 'num ws-size-cell ws-size-cell-alt'
                  : 'num ws-size-cell';

                const rowsHtml = sortedLines
                  .map((l, rIdx) => {
                    const prev = opts.getPrev(l);
                    const done = opts.getDone(l);
                    const rem = opts.getRem(l);

                    return `<tr${rowCls}>
                      ${
                        rIdx === 0
                          ? `<td class="${sizeCellCls}" rowspan="${sortedLines.length}">${esc(group.label)}</td>`
                          : ''
                      }
                      <td class="ws-color-cell"><b>${esc(l.color)}</b></td>
                      <td class="num">${l.orderedQty}</td>
                      <td class="num ${prev > 0 ? '' : 'zero'}">${prev}</td>
                      <td class="num ${done > 0 ? 'num-ok' : 'zero'}">${done}</td>
                      <td class="num ${rem > 0 ? 'num-wn' : 'num-ok'}">${rem}</td>
                    </tr>`;
                  })
                  .join('');

                return `<tbody class="ws-group">${rowsHtml}</tbody>`;
              })
              .join('');

            const totalRem = Math.max(0, totalOrdered - opts.totalDone);

            return `<table class="grouped-table compact-table ironing-table">
              <colgroup>
                <col style="width:11%" />
                <col style="width:33%" />
                <col style="width:14%" />
                <col style="width:14%" />
                <col style="width:14%" />
                <col style="width:14%" />
              </colgroup>
              <thead>
                <tr>
                  <th class="num">المقاس</th>
                  <th>اللون</th>
                  <th class="num">مطلوب</th>
                  <th class="num">${esc(opts.prevHeader)}</th>
                  <th class="num">${esc(opts.doneHeader)}</th>
                  <th class="num">متبقي</th>
                </tr>
              </thead>
              ${bodiesHtml}
              <tfoot>
                <tr>
                  <td colspan="2">الإجمالي</td>
                  <td class="num">${totalOrdered}</td>
                  <td class="num">${opts.totalPrev}</td>
                  <td class="num">${opts.totalDone}</td>
                  <td class="num">${totalRem}</td>
                </tr>
              </tfoot>
            </table>`;
          };

          const ironTableHtml = buildStageTable({
            prevHeader: 'مشغل',
            doneHeader: 'مكوي',
            getPrev: (l) => l.workshopReceived,
            getDone: (l) => l.ironedQty,
            getRem: (l) => l.remainingToIron,
            totalPrev: totalWorkshopRec,
            totalDone: totalIroned,
          });

          const packTableHtml = buildStageTable({
            prevHeader: 'مكوي',
            doneHeader: 'امبلاج',
            getPrev: (l) => l.ironedQty,
            getDone: (l) => l.packagingQty,
            getRem: (l) => l.remainingToPack,
            totalPrev: totalIroned,
            totalDone: totalPackaged,
          });

          body = `<div class="subcard">
              <div class="sub-heading" style="margin-top:0;">الكوي</div>
              ${ironTableHtml}
            </div>
            <div class="subcard">
              <div class="sub-heading" style="margin-top:0;">الامبلاج</div>
              ${packTableHtml}
            </div>`;
        }
      } else if (step.type === OrderStepType.ACCESSORY_FITTING) {
        if (totalFitted === 0) {
          emptyMessage = 'لم يتم تسجيل تركيب بعد';
        } else {
          const mat = renderProductionMatrix(lineStats, (l) => ({
            done: l.fittedQty,
          }));

          if (mat.usedMatrix) {
            body = mat.html;
          } else {
            body = `<table class="grouped-table compact-table">
                <thead>
                  <tr>
                    <th>اللون · المقاس</th>
                    <th class="num">مطلوب</th>
                    <th class="num">مشغل</th>
                    <th class="num">مركّب</th>
                    <th class="num">متبقي</th>
                  </tr>
                </thead>
                <tbody>
                  ${lineStats
                    .map(
                      (l, i) => `<tr${lineRowCls[i]}>
                        <td class="single-cell"><b>${esc(l.color)}</b> · ${esc(l.size)}</td>
                        <td class="num">${l.orderedQty}</td>
                        <td class="num">${l.workshopReceived}</td>
                        <td class="num num-ok">${l.fittedQty}</td>
                        <td class="num ${l.remainingToFit > 0 ? 'num-wn' : ''}">${l.remainingToFit}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td>الإجمالي</td>
                    <td class="num">${totalOrdered}</td>
                    <td class="num">${totalWorkshopRec}</td>
                    <td class="num">${totalFitted}</td>
                    <td class="num">${Math.max(0, totalOrdered - totalFitted)}</td>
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
          const deliveryBlocks: string[] = [];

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

            deliveryBlocks.push(
              hasLogs
                ? `<div class="subcard"><div class="sub-heading" style="margin-top:0;">ملخص التسليم</div>${summaryHtml}</div>`
                : summaryHtml,
            );
          }

          if (order.deliveries.length > 0) {
            deliveryBlocks.push(`<div class="subcard">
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
                        <td class="num date-cell">${fmtDate(d.createdAt)}</td>
                        <td class="single-cell">${itemsText}${d.note?.trim() ? ` <span class="cell-sub">· ${esc(d.note.trim())}</span>` : ''}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`);
          }

          if (order.returns.length > 0) {
            deliveryBlocks.push(`<div class="subcard">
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
                        <td class="num date-cell">${fmtDate(r.createdAt)}</td>
                        <td class="single-cell">${itemsText}${r.reason?.trim() ? ` <span class="cell-sub">· ${esc(r.reason.trim())}</span>` : ''}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`);
          }

          body = deliveryBlocks.join('');
        }
      }

      const isAutoOpenedIroning =
        step.type === OrderStepType.IRONING &&
        step.status === OrderStepStatus.NOT_STARTED &&
        totalWorkshopRec > 0;

      // Keep Accessories in progress (showing progress bar) whenever items are still not ready
      const hasPendingAccessories =
        step.type === OrderStepType.ACCESSORIES &&
        step.status !== OrderStepStatus.SKIPPED &&
        pendingPrepItems.length > 0;

      const effectiveStatus: OrderStepStatus =
        emptyMessage && step.status === OrderStepStatus.IN_PROGRESS
          ? OrderStepStatus.NOT_STARTED
          : hasPendingAccessories
            ? OrderStepStatus.IN_PROGRESS
            : isAutoOpenedIroning
              ? OrderStepStatus.IN_PROGRESS
              : step.status;

      const isNotStarted = effectiveStatus === OrderStepStatus.NOT_STARTED;
      const stepTitle = isNotStarted
        ? STEP_LABELS[step.type]
        : `${idx + 1}. ${STEP_LABELS[step.type]}`;
      const clothSupplierHtml =
        step.type === OrderStepType.CLOTH && clothSuppliers
          ? `<span class="step-supplier">${esc(clothSuppliers)}</span>`
          : '';

      const startedDateHtml = step.startedAt
        ? `<span class="step-started-date">${fmtDate(step.startedAt)}</span>`
        : '';
      const progress = getStepProgress(step.type, effectiveStatus);
      const rightControlHtml = renderStepRight(
        effectiveStatus,
        emptyMessage ? null : progress,
      );

      if (emptyMessage && !hasNoteOrHolds) {
        stepBlocks.push({
          kind: 'compact',
          html: `<div class="compact-tile">
            <div class="compact-tile-top">
              <div class="compact-title-group">
                <span class="compact-title">${esc(stepTitle)}</span>
                ${clothSupplierHtml}
                ${startedDateHtml}
              </div>
              ${rightControlHtml}
            </div>
            ${!isNotStarted ? `<div class="compact-msg">${esc(emptyMessage)}</div>` : ''}
          </div>`,
        });
        return;
      }

      if (emptyMessage && !body) {
        body = `<p class="empty">${esc(emptyMessage)}</p>`;
      }

      const stageHoldsHtml = stageHolds.length
        ? `<div class="rework-box">${stageHolds
            .map(
              (h) =>
                `<div class="rework-line">• <b>${esc(h.orderLine.color)} (${esc(h.orderLine.size)})</b> — ${h.quantity}: ${esc(h.reason)}</div>`,
            )
            .join('')}</div>`
        : '';

      const isThirdStep = idx === 2;

      stepBlocks.push({
        kind: 'full',
        html: `<section class="section${isThirdStep ? ' white-value-rows' : ''}">
          <div class="section-head">
            <div class="head-title-group">
              <h2>${esc(stepTitle)}</h2>
              ${clothSupplierHtml}
              ${startedDateHtml}
            </div>
            ${rightControlHtml}
          </div>
          ${step.note?.trim() ? `<div class="step-note"><b>ملاحظة:</b> ${esc(step.note.trim())}</div>` : ''}
          ${stageHoldsHtml}
          <div class="section-body">${body}</div>
        </section>`,
      });

      if (trailingBlock) {
        stepBlocks.push(trailingBlock);
      }
    });

    const stageBlocksHtml = stepBlocks
      .map((b) => `<div data-kind="${b.kind}">${b.html}</div>`)
      .join('');

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4; margin: 0.5mm 2mm 3.8mm 1mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #1E293B;
      background: #FFF;
      font-size: 9.5px;
      line-height: 1.18;
      direction: rtl;
    }

    /* Full-width compact header */
    .header {
      border: 1px solid #CFDDF0;
      border-top: 2.5px solid #1D4ED8;
      border-radius: 4px;
      padding: 3px 5px;
      background: #F8FAFD;
      margin-bottom: 2.5px;
      break-inside: avoid;
    }
    .info-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.9fr) minmax(0, 0.85fr) minmax(0, 1.05fr) minmax(0, 0.95fr) minmax(0, 1.15fr);
      gap: 3px;
    }
    .info-box {
      background: #FFF;
      border: 1px solid #DCE6F3;
      border-radius: 3px;
      padding: 2.5px 5px;
      min-width: 0;
      overflow: hidden;
    }
    .info-label {
      font-size: 8px;
      color: #64748B;
      display: block;
      line-height: 1.15;
      margin-bottom: 1px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .info-val {
      font-size: 11px;
      font-weight: 700;
      color: #1E293B;
      line-height: 1.2;
      display: block;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .info-val-primary {
      color: #1D4ED8;
      font-weight: 800;
    }
    .order-note {
      margin-top: 2.5px;
      padding: 1.5px 5px;
      background: #FFF;
      border-right: 2.5px solid #1D4ED8;
      border-radius: 2px;
      color: #475569;
      font-size: 8.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .repeat-banner {
      margin-top: 2.5px;
      padding: 1.5px 5px;
      background: #EEF4FF;
      border: 1px solid #C7D8FA;
      border-radius: 3px;
      color: #1D4ED8;
      font-size: 8.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .repeat-note { color: #475569; font-weight: 400; }

    /* Clean white fixed 50/50 two-column RTL layout */
    .two-col-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 0;
      align-items: stretch;
      align-content: start;
      break-inside: auto;
    }
    .page-break {
      break-before: page;
      page-break-before: always;
    }
    .col-stack {
      display: block;
      min-width: 0;
      background: #FFF;
      break-inside: auto;
    }
    .col-right {
      padding: 0 18px 0 2.5px;
      border-left: 1px solid #E5EDF7;
    }
    .col-left {
      padding: 0 19px 0 0;
    }
    .col-stack > * {
      margin-bottom: 3px;
    }
    .col-stack > *:last-child {
      margin-bottom: 0;
    }

    /* Sections (step header outdented 18px right past tables) */
    .section {
      border: 1px solid #D5E1F0;
      border-radius: 4px;
      min-width: 0;
      background: #FFF;
      break-inside: auto;
    }
    .ws-summary-section {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ws-summary-section .section-head {
      margin-right: 0;
      border-right: 2px solid #1D4ED8;
      padding: 2px 5px 2px 4px;
    }
    .hold-section {
      border-color: #DC9F9F;
      margin: 0 18px 3px 0;
    }
    .hold-section .section-head {
      background: #FBEAEA;
      color: #9F1D25;
      border-color: #E5B4B4;
      border-right-color: #C81E1E;
    }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 4px;
      margin-right: -18px;
      margin-top: -1px;
      padding: 2px 2px 2px 4px;
      background: #EAF2FE;
      border: 1px solid #C7D9F2;
      border-right: 2.5px solid #1D4ED8;
      border-radius: 3px 3px 0 0;
      flex-wrap: nowrap;
      break-after: avoid;
      page-break-after: avoid;
    }
    .head-title-group {
      display: flex;
      align-items: center;
      flex-wrap: nowrap;
      gap: 4px;
      min-width: 0;
      flex: 1 1 auto;
      overflow: hidden;
    }
    .section-head h2 {
      margin: 0;
      font-size: 9.5px;
      font-weight: 800;
      color: #1E293B;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .step-supplier {
      font-size: 8px;
      font-weight: 700;
      color: #1D4ED8;
      background: rgba(255, 255, 255, 0.85);
      border: 1px solid #C7D8FA;
      border-radius: 3px;
      padding: 0 4px;
      line-height: 1.35;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
      flex-shrink: 1;
    }

    .step-started-date {
      font-size: 7.5px;
      font-weight: 600;
      color: #475569;
      background: rgba(255, 255, 255, 0.78);
      border: 1px solid #CBD9ED;
      border-radius: 3px;
      padding: 0 3.5px;
      line-height: 1.35;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .head-progress {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 7.5px;
      color: #334155;
      background: rgba(255, 255, 255, 0.88);
      border: 1px solid #C7D8FA;
      border-radius: 3px;
      padding: 0 3px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
      flex-shrink: 0;
    }
    .hp-text { color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hp-bar {
      display: inline-block;
      width: 24px;
      height: 3.5px;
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
    .hp-pct { font-weight: 700; color: #1D4ED8; flex-shrink: 0; }

    /* Stacked closed / skipped step tiles (1 per row, aligned with step headers) */
    .compact-tile {
      margin-right: -18px;
      border: 1px solid #DCE6F3;
      border-right: 2px solid #94A3B8;
      border-radius: 3px;
      background: #F8FAFD;
      padding: 2px 5px;
      min-width: 0;
      overflow: hidden;
      break-inside: avoid;
    }
    .compact-tile-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 3px;
      flex-wrap: nowrap;
    }
    .compact-title-group {
      display: flex;
      align-items: center;
      gap: 3px;
      min-width: 0;
      overflow: hidden;
    }
    .compact-title { font-size: 8.5px; font-weight: 700; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .compact-msg { font-size: 7.5px; color: #64748B; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .section-body { display: block; padding: 2.5px 1px 2.5px 3px; break-inside: auto; }
    .section-body > * { margin-bottom: 2.5px; }
    .section-body > *:last-child { margin-bottom: 0; }

    .pill { padding: 0.5px 4.5px; border-radius: 999px; font-size: 7.5px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
    .pill-ok { background: #E2F3EB; color: #0F9D58; }
    .pill-bad { background: #F8E4E4; color: #9F1D25; }
    .pill-muted { background: #FFF; color: #64748B; border: 1px solid #CFDDF0; }

    .step-note {
      margin: 2px 1px 0 3px;
      padding: 1px 4.5px;
      background: #F8FAFD;
      border-radius: 2px;
      color: #334155;
      font-size: 8px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rework-box {
      margin: 2px 1px 0 3px;
      padding: 1.5px 4.5px;
      background: #FBEAEA;
      border-radius: 2px;
      color: #9F1D25;
      font-size: 8px;
      break-inside: avoid;
    }
    .rework-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 1px; }
    .rework-line:last-child { margin-bottom: 0; }

    .subcard {
      border: 1px solid #E2EAF5;
      border-radius: 3px;
      padding: 2px 3.5px;
      min-width: 0;
      background: #FFF;
      break-inside: auto;
    }
    .all-done-box {
      background: #EBF7F1;
      border-color: #B7E4CE;
      color: #0B6B3B;
      font-size: 8.5px;
      font-weight: 700;
      text-align: center;
      padding: 2.5px 4px;
    }
    .subcard-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: nowrap;
      gap: 4px;
      margin-bottom: 1.5px;
      font-size: 8.5px;
      break-after: avoid;
    }
    .subcard-head strong {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    /* Pattern per-image cards: zero wasted left/right space around image */
    .pattern-photo-flex {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 2px;
      align-items: flex-start;
    }
    .pattern-photo-card {
      display: inline-flex;
      flex-direction: column;
      width: fit-content;
      min-width: 86px;
      max-width: 100%;
      border: 1px solid #E2EAF5;
      border-radius: 3px;
      overflow: hidden;
      background: #FFF;
      break-inside: avoid;
    }
    .pattern-photo-thumb {
      display: block;
      padding: 0;
      margin: 0;
      border-bottom: 1px solid #E2EAF5;
      background: #FFF;
      line-height: 0;
    }
    .pattern-photo-thumb img {
      display: block;
      height: 64px;
      width: auto;
      max-width: 100%;
      margin: 0 auto;
    }
    .pattern-photo-specs {
      background: #FFF;
      padding: 2px 4px;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .pp-spec-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 4px;
      font-size: 7.5px;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
    }
    .pp-spec-label {
      color: #64748B;
      font-weight: 600;
      flex-shrink: 0;
    }
    .pp-spec-val {
      color: #1E293B;
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      font-variant-numeric: tabular-nums;
    }
    .pp-spec-note {
      font-size: 7px;
      color: #475569;
      border-top: 1px dashed #E2EAF5;
      padding-top: 1px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Multiple pattern versions side-by-side */
    .pattern-versions-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 3px;
      align-items: start;
    }
    .pattern-versions-grid.multi {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .pattern-version-card {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .pattern-dims-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 2px;
      margin: 2px 0;
    }
    .pdim-cell {
      background: #F8FAFD;
      border: 1px solid #E2EAF5;
      border-radius: 2px;
      padding: 1.5px 3px;
      text-align: center;
      min-width: 0;
      overflow: hidden;
    }
    .pdim-label {
      display: block;
      font-size: 6.8px;
      color: #64748B;
      line-height: 1.15;
    }
    .pdim-val {
      display: block;
      font-size: 8px;
      font-weight: 700;
      color: #1E293B;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pattern-extra-meta {
      display: flex;
      flex-direction: column;
      gap: 1px;
      margin-bottom: 1.5px;
    }
    .pattern-versions-grid.multi .pattern-photo-card {
      min-width: 0;
    }
    .pattern-versions-grid.multi .pattern-photo-thumb img {
      height: 52px;
    }

    .acc-done-summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 3px;
      margin-top: 3px;
      padding: 2px 4px;
      background: #F0FDF4;
      border: 1px solid #BBF7D0;
      border-radius: 3px;
      font-size: 7.5px;
      color: #166534;
    }
    .acc-done-title {
      font-weight: 700;
      white-space: nowrap;
    }
    .acc-done-chip {
      background: #FFF;
      border: 1px solid #BBF7D0;
      border-radius: 2px;
      padding: 0 3.5px;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .rolls-cell {
      vertical-align: middle;
      font-weight: 700;
      color: #1D4ED8;
      white-space: nowrap;
    }
    .weight-cell {
      vertical-align: middle;
      font-weight: 700;
      color: #1E293B;
      white-space: nowrap;
    }
    .date-cell {
      font-size: 7.5px;
      color: #334155;
      white-space: nowrap;
    }
    .zero { color: #B0BDCE; }
    .sub-ord { color: #7C8CA3; font-size: 7px; font-weight: 400; }
    .bad-tag { color: #C81E1E; font-size: 7px; font-weight: 700; margin-right: 1px; }

    .meta-inline {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      align-items: center;
      font-size: 7.5px;
      color: #475569;
      margin-bottom: 1px;
    }
    .note-line {
      color: #475569;
      font-size: 7.5px;
      margin-bottom: 1px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .note-inline { color: #475569; font-size: 7.5px; font-weight: 400; }
    .files-block {
      margin-top: 1.5px;
      padding-top: 1.5px;
      border-top: 1px dashed #CFDDF0;
    }
    .file-line {
      font-size: 7.5px;
      color: #1D4ED8;
      margin-bottom: 0.5px;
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
      gap: 3px;
      font-weight: 700;
      font-size: 8px;
      color: #334155;
      margin: 2px 0 1.5px;
      break-after: avoid;
      white-space: nowrap;
    }

    .photo-grid { display: flex; flex-wrap: wrap; gap: 3px; margin: 2px 0 0; }
    .photo-item { width: 68px; height: 56px; border: 1px solid #CFDDF0; border-radius: 3px; overflow: hidden; flex-shrink: 0; background: #FFF; }
    .photo-item img { width: 100%; height: 100%; object-fit: cover; }

    /* Single-Line Dense Tables */
    table {
      width: 100%;
      table-layout: auto;
      border-collapse: collapse;
      margin-top: 1px;
      font-size: 8px;
    }
    table.workshop-table,
    table.workshop-summary-table,
    table.ironing-table {
      table-layout: fixed;
    }
    table.compact-table th,
    table.compact-table td {
      padding: 1px 2.5px;
    }
    table.tight-matrix {
      font-size: 7.2px;
    }
    table.tight-matrix th,
    table.tight-matrix td {
      padding: 1px 1.5px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td {
      border: 1px solid #D5E1F0;
      padding: 1px 2.5px;
      text-align: right;
      vertical-align: middle;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    th {
      background: #F4F7FC;
      color: #334155;
      font-weight: 700;
      font-size: 7.5px;
    }
    tbody tr:nth-child(even) { background: #FAFBFD; }
    table.grouped-table tbody tr { background: #FFF; }
    table.grouped-table tbody tr.color-group-alt { background: #F4F8FF; }
    /* Step 3: keep header (thead) and total (tfoot) shaded, make value rows white */
    .section.white-value-rows table tbody tr:not(.acc-group-head),
    .section.white-value-rows table.grouped-table tbody tr.color-group-alt,
    .section.white-value-rows table td.ws-size-cell-alt {
      background: #FFF;
    }
    table.grouped-table tbody tr.acc-group-head {
      background: #EEF4FF;
      border-top: 1px solid #BFD3F0;
      break-after: avoid;
      page-break-after: avoid;
    }
    table.grouped-table tbody tr.acc-group-head td {
      padding: 1.5px 3.5px;
      color: #1E3A8A;
      font-size: 7.5px;
    }
    /* Merged size cell in Workshop & Ironing tables */
    table.workshop-table td.ws-size-cell,
    table.ironing-table td.ws-size-cell {
      font-weight: 800;
      font-size: 8.5px;
      color: #1E3A8A;
      background: #FFFFFF;
      vertical-align: middle;
      border-top: 1.5px solid #BFD3F0;
    }
    table.workshop-table td.ws-size-cell-alt,
    table.ironing-table td.ws-size-cell-alt {
      background: #EEF4FF;
    }
    table.workshop-table tbody.ws-group:not(:first-of-type) tr:first-child td,
    table.ironing-table tbody.ws-group:not(:first-of-type) tr:first-child td {
      border-top: 1.5px solid #BFD3F0;
    }
    .acc-group-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
      overflow: hidden;
    }
    .acc-group-title {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .acc-mini-thumb {
      width: 16px;
      height: 16px;
      border-radius: 2px;
      border: 1px solid #BFD3F0;
      object-fit: cover;
      flex-shrink: 0;
    }
    .acc-group-meta {
      font-weight: 700;
      color: #1D4ED8;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      flex-shrink: 0;
    }
    tfoot td {
      background: #F1F5FC;
      font-weight: 700;
      color: #1E293B;
      border-top: 1px solid #B7CBE8;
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
      max-width: 66px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ws-name-cell,
    .ws-color-cell {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .acc-item-cell {
      max-width: 195px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .single-cell {
      max-width: 175px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .cell-sub {
      font-size: 7px;
      color: #64748B;
      font-weight: 400;
    }
    .empty { margin: 0; color: #64748B; font-size: 8px; white-space: nowrap; }
  </style>
</head>
<body>
  <header class="header">
    <div class="info-grid">
      <div class="info-box"><span class="info-label">اسم الموديل</span><span class="info-val info-val-primary">${esc(order.title?.trim() || 'بدون عنوان')}</span></div>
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
  <div id="pages-root"></div>
  <div id="measure-stage">${stageBlocksHtml}</div>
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
      await page.setViewport({ width: 782, height: 1104 });
      await page.emulateMediaType('print');
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(PACK_COLUMNS_SCRIPT);

      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: `
          <div style="width:100%;padding:0 2mm 0 1mm;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-size:6.5px;line-height:1;color:#64748B;display:flex;justify-content:space-between;align-items:center;" dir="rtl">
            <span>طلب #${esc(order.orderNumber)} · موديل ${esc(modelCode)}${order.season?.trim() ? ` · ${esc(order.season.trim())}` : ''}</span>
            <span>تصدير: ${esc(exportTimestamp)}</span>
            <span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span>
          </div>`,
        margin: { top: '0.5mm', bottom: '3.8mm', left: '1mm', right: '2mm' },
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
