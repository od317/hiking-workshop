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

interface StepProgress {
  done: number;
  remaining: number;
  total: number;
  unit?: string;
  extra?: string;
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

function renderProgressStrip(progress: StepProgress): string {
  const pct =
    progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;
  const unitSuffix = progress.unit ? ` ${esc(progress.unit)}` : '';

  return `
    <div class="step-progress">
      <div class="progress-stats">
        <span class="stat-chip stat-done">المكتمل: <b>${progress.done}</b>${unitSuffix}</span>
        <span class="stat-chip stat-rem">المتبقي: <b>${progress.remaining}</b>${unitSuffix}</span>
        <span class="stat-chip stat-total">الإجمالي: <b>${progress.total}</b>${unitSuffix}</span>
        ${progress.extra ? `<span class="stat-chip stat-extra">${esc(progress.extra)}</span>` : ''}
      </div>
      <div class="progress-bar-wrap">
        <div class="progress-bar-track">
          <div class="progress-bar-fill ${progress.remaining === 0 && progress.total > 0 ? 'fill-ok' : ''}" style="width:${pct}%"></div>
        </div>
        <span class="progress-pct">${pct}%</span>
      </div>
    </div>`;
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

    const modelNumber =
      (order as { modelNumber?: string | null }).modelNumber?.trim() ||
      order.sourceOrder?.orderNumber?.trim() ||
      '—';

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
        <span class="repeat-icon">🔁</span>
        <div class="repeat-text">
          <div class="repeat-label"><b>${esc(label)}</b></div>
          ${order.repeatNote ? `<div class="repeat-note">ملاحظة التكرار: ${esc(order.repeatNote)}</div>` : ''}
        </div>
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
        include: {
          orderMaterial: {
            select: {
              customName: true,
              unit: true,
              material: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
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
      accessoryColor: string;
      clothColor: string | null;
      neededQty: number;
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
          accessoryColor: accColor,
          clothColor: null,
          neededQty: round3(Number(om.quantity || 0)),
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
                accessoryColor: accColor,
                clothColor: cleanCloth,
                neededQty: needed,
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
              accessoryColor: accColor,
              clothColor: null,
              neededQty: needed,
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

      const readyQty = round3(
        directFromNotSent + directFromNeedsFix + recReady,
      );
      const inPrepQty = Math.max(
        0,
        round3(sentFromNotSent + sentFromNeedsFix - (recReady + recNeedsFix)),
      );
      const needsFixQty = Math.max(
        0,
        round3(recNeedsFix - sentFromNeedsFix - directFromNeedsFix),
      );
      const notSentQty = Math.max(
        0,
        round3(seed.neededQty - directFromNotSent - sentFromNotSent),
      );

      return {
        ...seed,
        notSentQty,
        inPrepQty,
        readyQty,
        needsFixQty,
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

    const getVariantRollsLeft = (
      matVariants:
        | Array<{
            id: string;
            color: string;
            rolls: unknown;
            rollsCount: unknown;
          }>
        | undefined,
      color: string,
      variantId?: string | null,
    ): number | null => {
      if (!matVariants?.length) return null;
      const matched =
        (variantId ? matVariants.find((v) => v.id === variantId) : null) ??
        matVariants.find(
          (v) => v.color.trim().toLowerCase() === color.trim().toLowerCase(),
        );
      if (!matched) return null;
      if (matched.rollsCount != null) {
        const n = Number(matched.rollsCount);
        if (Number.isFinite(n)) return Math.max(0, Math.round(n * 1000) / 1000);
      }
      if (Array.isArray(matched.rolls)) {
        return matched.rolls.filter((r) => Number(r) > 0).length;
      }
      return null;
    };

    const patternAttachments = order.patterns.length
      ? await this.prisma.patternAttachment.findMany({
          where: { patternId: { in: order.patterns.map((p) => p.id) } },
          include: { attachment: true },
          orderBy: { createdAt: 'asc' },
        })
      : [];

    const sampleLinks = order.samples.length
      ? await this.prisma.sampleAttachment.findMany({
          where: { sampleId: { in: order.samples.map((s) => s.id) } },
          include: { attachment: true },
          orderBy: { createdAt: 'asc' },
        })
      : [];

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

    const heroPhotoHtml = (uri?: string | null) =>
      uri ? `<div class="photo-hero"><img src="${uri}" alt="" /></div>` : '';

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
      if (status === OrderStepStatus.SKIPPED) return null;
      const taskDone = status === OrderStepStatus.DONE ? 1 : 0;

      switch (stepType) {
        case OrderStepType.PATTERN:
          return {
            done: taskDone,
            remaining: 1 - taskDone,
            total: 1,
            extra: `${order.patterns.length} نسخة مسجلة`,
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
            extra: `${fabrics.length} أصناف قماش`,
          };
        case OrderStepType.ACCESSORIES:
          return {
            done: taskDone,
            remaining: 1 - taskDone,
            total: 1,
            extra: hasAccessoryPrepActivity
              ? `${accessories.length} أصناف إكسسوار · جاهز ${prepTotals.readyQty}/${prepTotals.neededQty}`
              : `${accessories.length} أصناف إكسسوار`,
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
            extra: `مرسل للمشغل: ${totalWorkshopSent}`,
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
            extra:
              totalQcRejected > 0 ? `مرفوض: ${totalQcRejected}` : undefined,
          };
        case OrderStepType.DELIVERY:
          return {
            done: totalDelivered,
            remaining: Math.max(0, totalOrdered - totalDelivered),
            total: totalOrdered,
            unit: 'قطعة',
            extra: totalReturned > 0 ? `مرتجع: ${totalReturned}` : undefined,
          };
      }
    };

    const holdsHtml =
      order.holds.length > 0
        ? `<section class="section hold-section">
            <div class="section-head">
              <h2>القطع المرتجعة للتعديل والمعلقات المفتوحة (${order.holds.length})</h2>
              <span class="pill pill-bad">${totalOpenHold} قطعة معلقة</span>
            </div>
            <div class="section-body">
              <table>
                <thead>
                  <tr>
                    <th>اللون / المقاس</th>
                    <th class="num">الكمية</th>
                    <th>من</th>
                    <th>إلى</th>
                    <th>ملاحظة التعديل</th>
                  </tr>
                </thead>
                <tbody>
                  ${order.holds
                    .map(
                      (h) => `<tr>
                        <td class="wrap-cell"><b>${esc(h.orderLine.color)}</b> · ${esc(h.orderLine.size)}</td>
                        <td class="num"><b>${h.quantity}</b></td>
                        <td class="wrap-cell">${h.fromStage ? esc(STEP_LABELS[h.fromStage]) : '—'}</td>
                        <td class="wrap-cell">${esc(STEP_LABELS[h.stage])}</td>
                        <td class="wrap-cell wrap-wide">${esc(h.reason)}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>`
        : '';

    const stepsHtml = order.steps
      .map((step, idx) => {
        const progress = getStepProgress(step.type, step.status);
        let body = '';

        if (step.status === OrderStepStatus.SKIPPED) {
          body = `<p class="empty">تم تحديد هذه المرحلة كغير مطلوبة (متجاوزة).</p>`;
        } else if (step.type === OrderStepType.PATTERN) {
          body = order.patterns.length
            ? order.patterns
                .map((p) => {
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

                  return `<div class="subcard">
                    <div class="subcard-head">
                      <strong>نسخة #${p.versionNum}</strong>
                      <span>${esc(p.designerName || '—')} · ${fmtDate(p.receivedAt, true)}</span>
                    </div>
                    ${p.stepDate ? `<div class="note-line"><b>تاريخ المرحلة:</b> ${fmtDate(p.stepDate)}</div>` : ''}
                    ${p.spreadingLocation ? `<div class="note-line"><b>مكان مد الباترون:</b> ${esc(p.spreadingLocation)}</div>` : ''}
                    ${p.spreadingDate ? `<div class="note-line"><b>تاريخ مد الباترون:</b> ${fmtDate(p.spreadingDate)}</div>` : ''}
                    ${p.note ? `<div class="note-line"><b>ملاحظة:</b> ${esc(p.note)}</div>` : ''}
                    ${filesHtml ? `<div class="files-block">${filesHtml}</div>` : ''}
                    ${photoGridHtml(patternPhotoMap.get(p.id) ?? [])}
                  </div>`;
                })
                .join('')
            : `<p class="empty">لا توجد نسخ باترون مسجلة.</p>`;
        } else if (step.type === OrderStepType.SAMPLE) {
          body = order.samples.length
            ? order.samples
                .map(
                  (s) => `<div class="subcard">
                    <div class="subcard-head">
                      <strong>محاولة #${s.attemptNum} — ${esc(SAMPLE_STATUS_AR[s.status] ?? s.status)}</strong>
                      <span>${fmtDate(s.createdAt)}</span>
                    </div>
                    ${s.note ? `<div class="note-line"><b>ملاحظة الفحص:</b> ${esc(s.note)}</div>` : ''}
                    ${s.decisionNote ? `<div class="note-line"><b>ملاحظة الزبون:</b> ${esc(s.decisionNote)}</div>` : ''}
                    ${photoGridHtml(samplePhotoMap.get(s.id) ?? [])}
                  </div>`,
                )
                .join('')
            : `<p class="empty">لا توجد محاولات مساطر مسجلة.</p>`;
        } else if (step.type === OrderStepType.CLOTH) {
          body = fabrics.length
            ? fabrics
                .map((f) => {
                  const totalBd = f.breakdowns.reduce(
                    (sum, b) => sum + Number(b.quantity || 0),
                    0,
                  );
                  const heroUri = materialFirstPhotoMap.get(f.id);

                  const groupedByColor = new Map<string, typeof f.breakdowns>();
                  for (const b of f.breakdowns) {
                    const key = (b.color ?? '').trim().toLowerCase();
                    const list = groupedByColor.get(key) ?? [];
                    list.push(b);
                    groupedByColor.set(key, list);
                  }

                  const rollsSummaryItems: string[] = [];
                  for (const [key, group] of groupedByColor.entries()) {
                    const first = group[0];
                    const rollsLeft = getVariantRollsLeft(
                      f.material?.variants,
                      first.color,
                      first.materialVariantId,
                    );
                    if (rollsLeft != null) {
                      rollsSummaryItems.push(
                        `<span class="rolls-badge">${esc(first.color)}: <b>${fmtNum(rollsLeft)}</b> رول متبقي</span>`,
                      );
                    } else if (!key) {
                      rollsSummaryItems.push(
                        `<span class="rolls-badge">غير محدد</span>`,
                      );
                    }
                  }

                  const rowsHtml = [...groupedByColor.values()]
                    .map((group, groupIdx) => {
                      const rowClass =
                        groupIdx % 2 === 0 ? ' class="color-group-alt"' : '';
                      const first = group[0];
                      const rollsLeft = getVariantRollsLeft(
                        f.material?.variants,
                        first.color,
                        first.materialVariantId,
                      );
                      const rollsCellText =
                        rollsLeft != null ? `${fmtNum(rollsLeft)} رول` : '—';

                      return group
                        .map(
                          (b, rIdx) => `<tr${rowClass}>
                            <td class="color-cell">${esc(b.color)}</td>
                            <td class="num">${esc(b.size || '—')}</td>
                            <td class="num"><b>${fmtNum(b.quantity)}</b></td>
                            ${
                              rIdx === 0
                                ? `<td class="num rolls-cell" rowspan="${group.length}">${esc(rollsCellText)}</td>`
                                : ''
                            }
                          </tr>`,
                        )
                        .join('');
                    })
                    .join('');

                  return `<div class="subcard">
                    <div class="subcard-head">
                      <strong>${esc(f.material?.name ?? f.customName ?? 'قماش')}</strong>
                      <span>الإجمالي: <b>${fmtNum(f.quantity)}</b> ${esc(f.unit)}</span>
                    </div>
                    ${rollsSummaryItems.length ? `<div class="rolls-strip">${rollsSummaryItems.join('')}</div>` : ''}
                    ${f.note ? `<div class="note-line"><b>ملاحظة:</b> ${esc(f.note)}</div>` : ''}
                    ${heroPhotoHtml(heroUri)}
                    ${
                      f.breakdowns.length
                        ? `<table class="grouped-table">
                            <thead>
                              <tr>
                                <th>اللون</th>
                                <th class="num">المقاس</th>
                                <th class="num">الكمية</th>
                                <th class="num">الرولات المتبقية</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${rowsHtml}
                            </tbody>
                            <tfoot>
                              <tr>
                                <td colspan="2">المجموع</td>
                                <td class="num">${fmtNum(totalBd)}</td>
                                <td class="num">—</td>
                              </tr>
                            </tfoot>
                          </table>`
                        : ''
                    }
                  </div>`;
                })
                .join('')
            : `<p class="empty">لم يتم إضافة أقمشة لهذا الطلب.</p>`;
        } else if (step.type === OrderStepType.ACCESSORIES) {
          const accessoriesListHtml = accessories.length
            ? accessories
                .map((a) => {
                  const totalBd = a.breakdowns.reduce(
                    (sum, b) => sum + Number(b.quantity || 0),
                    0,
                  );
                  return `<div class="subcard">
                    <div class="subcard-head">
                      <strong>${esc(a.material?.name ?? a.customName ?? 'إكسسوار')}</strong>
                      <span>الإجمالي: <b>${fmtNum(a.quantity)}</b> ${esc(a.unit)}</span>
                    </div>
                    ${a.note ? `<div class="note-line"><b>ملاحظة:</b> ${esc(a.note)}</div>` : ''}
                    ${heroPhotoHtml(materialFirstPhotoMap.get(a.id))}
                    ${
                      a.breakdowns.length
                        ? `<table>
                            <thead>
                              <tr>
                                <th>اللون</th>
                                <th>مرتبط بقماش</th>
                                <th class="num">الكمية</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${a.breakdowns
                                .map((b) => {
                                  const linkedColors = (
                                    b.clothColors?.length
                                      ? b.clothColors
                                      : b.clothColor
                                        ? [b.clothColor]
                                        : []
                                  )
                                    .map((c) => c.trim())
                                    .filter(
                                      (c) =>
                                        c &&
                                        orderFabricColors.has(c.toLowerCase()),
                                    );
                                  const linkedLabel = linkedColors.length
                                    ? linkedColors.join('، ')
                                    : b.clothColor || 'غير مرتبط';

                                  return `<tr>
                                      <td class="color-cell">${esc(b.color)}</td>
                                      <td class="color-cell">${esc(linkedLabel)}</td>
                                      <td class="num"><b>${fmtNum(b.quantity)}</b> ${esc(a.unit)}</td>
                                    </tr>`;
                                })
                                .join('')}
                            </tbody>
                            <tfoot>
                              <tr>
                                <td colspan="2">المجموع</td>
                                <td class="num">${fmtNum(totalBd)} ${esc(a.unit)}</td>
                              </tr>
                            </tfoot>
                          </table>`
                        : ''
                    }
                  </div>`;
                })
                .join('')
            : `<p class="empty">${
                fabrics.length === 0
                  ? 'لم يتم إضافة أقمشة لهذا الطلب بعد — لا يمكن عرض الإكسسوارات المرتبطة.'
                  : 'لا توجد إكسسوارات مرتبطة بألوان أقمشة هذا الطلب.'
              }</p>`;

          let prepHtml = '';
          if (hasAccessoryPrepActivity) {
            const prepStatusTable =
              prepItems.length > 0
                ? `<div class="sub-heading">تجهيز الإكسسوارات</div>
                   <div class="progress-stats" style="margin-bottom:5px;">
                     <span class="stat-chip stat-extra">لم يُرسل: <b>${prepTotals.notSentQty}</b></span>
                     <span class="stat-chip stat-rem">قيد التجهيز: <b>${prepTotals.inPrepQty}</b></span>
                     <span class="stat-chip stat-done">جاهز: <b>${prepTotals.readyQty}</b></span>
                     ${prepTotals.needsFixQty > 0 ? `<span class="stat-chip stat-bad">يحتاج تعديل: <b>${prepTotals.needsFixQty}</b></span>` : ''}
                   </div>
                   <table>
                     <thead>
                       <tr>
                         <th>الإكسسوار</th>
                         <th>اللون / القماش</th>
                         <th class="num">مطلوب</th>
                         <th class="num">لم يُرسل</th>
                         <th class="num">قيد التجهيز</th>
                         <th class="num">جاهز</th>
                         <th class="num">تعديل</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${prepItems
                         .map(
                           (it) => `<tr>
                             <td class="wrap-cell">${esc(it.accessoryName)}</td>
                             <td class="wrap-cell">${esc(it.accessoryColor)}${it.clothColor ? ` <span class="note-inline">(${esc(it.clothColor)})</span>` : ''}</td>
                             <td class="num">${fmtNum(it.neededQty)}</td>
                             <td class="num">${fmtNum(it.notSentQty)}</td>
                             <td class="num ${it.inPrepQty > 0 ? 'num-wn' : ''}">${fmtNum(it.inPrepQty)}</td>
                             <td class="num num-ok">${fmtNum(it.readyQty)}</td>
                             <td class="num ${it.needsFixQty > 0 ? 'num-bad' : ''}">${fmtNum(it.needsFixQty)}</td>
                           </tr>`,
                         )
                         .join('')}
                     </tbody>
                     <tfoot>
                       <tr>
                         <td colspan="2">الإجمالي</td>
                         <td class="num">${fmtNum(prepTotals.neededQty)}</td>
                         <td class="num">${fmtNum(prepTotals.notSentQty)}</td>
                         <td class="num">${fmtNum(prepTotals.inPrepQty)}</td>
                         <td class="num">${fmtNum(prepTotals.readyQty)}</td>
                         <td class="num">${fmtNum(prepTotals.needsFixQty)}</td>
                       </tr>
                     </tfoot>
                   </table>`
                : '';

            const prepBatchesTable =
              prepBatches.length > 0
                ? `<div class="sub-heading">دفعات التجهيز لدى المشاغل (${prepBatches.length})</div>
                   <table>
                     <thead>
                       <tr>
                         <th>المشغل</th>
                         <th>الإكسسوار / اللون</th>
                         <th>العملية</th>
                         <th class="num">مرسل</th>
                         <th class="num">جاهز</th>
                         <th class="num">تعديل</th>
                         <th class="num">متبقي</th>
                         <th class="num">الأجر</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${prepBatches
                         .map((b) => {
                           const sent = round3(Number(b.sentQty || 0));
                           const ready = round3(
                             b.receipts.reduce(
                               (s, r) => s + Number(r.readyQty || 0),
                               0,
                             ),
                           );
                           const fix = round3(
                             b.receipts.reduce(
                               (s, r) => s + Number(r.needsFixQty || 0),
                               0,
                             ),
                           );
                           const rem = Math.max(0, round3(sent - ready - fix));
                           const accName =
                             b.orderMaterial.material?.name ??
                             b.orderMaterial.customName ??
                             'إكسسوار';
                           const colorLabel = b.clothColor
                             ? `${b.accessoryColor} (${b.clothColor})`
                             : b.accessoryColor;

                           return `<tr>
                             <td class="wrap-cell wrap-med">
                               <b>${esc(b.workshop.name)}</b>
                               ${b.note?.trim() ? `<div class="cell-sub">${esc(b.note.trim())}</div>` : ''}
                             </td>
                             <td class="wrap-cell">${esc(accName)} · ${esc(colorLabel)}</td>
                             <td class="wrap-cell">${esc(b.processName)}</td>
                             <td class="num">${fmtNum(sent)}</td>
                             <td class="num num-ok">${fmtNum(ready)}</td>
                             <td class="num ${fix > 0 ? 'num-bad' : ''}">${fmtNum(fix)}</td>
                             <td class="num ${rem > 0 ? 'num-wn' : ''}">${fmtNum(rem)}</td>
                             <td class="num">${b.ratePerPieceMinor > 0 ? `${b.ratePerPieceMinor} ل.س` : '—'}</td>
                           </tr>`;
                         })
                         .join('')}
                     </tbody>
                   </table>`
                : '';

            const prepDirectTable =
              prepRecords.length > 0
                ? `<div class="sub-heading">سجل الجاهز المباشر (${prepRecords.length})</div>
                   <table>
                     <thead>
                       <tr>
                         <th>التاريخ</th>
                         <th>الإكسسوار / اللون</th>
                         <th>العملية</th>
                         <th class="num">الكمية</th>
                         <th>ملاحظة</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${prepRecords
                         .map((r) => {
                           const accName =
                             r.orderMaterial.material?.name ??
                             r.orderMaterial.customName ??
                             'إكسسوار';
                           const colorLabel = r.clothColor
                             ? `${r.accessoryColor} (${r.clothColor})`
                             : r.accessoryColor;
                           return `<tr>
                             <td class="wrap-cell">${fmtDate(r.createdAt)}</td>
                             <td class="wrap-cell">${esc(accName)} · ${esc(colorLabel)}</td>
                             <td class="wrap-cell">${esc(r.processName)}</td>
                             <td class="num num-ok">${fmtNum(r.quantity)} ${esc(r.orderMaterial.unit)}</td>
                             <td class="wrap-cell wrap-med">${esc(r.note || '—')}</td>
                           </tr>`;
                         })
                         .join('')}
                     </tbody>
                   </table>`
                : '';

            prepHtml = `${prepStatusTable}${prepBatchesTable}${prepDirectTable}`;
          } else if (allAccessories.length > 0) {
            prepHtml = `<p class="empty" style="margin-top:6px;">لم يتم تسجيل عمليات تجهيز إكسسوار بعد.</p>`;
          }

          body = `${accessoriesListHtml}${prepHtml}`;
        } else if (step.type === OrderStepType.CUTTING) {
          body =
            totalCut > 0
              ? `<table>
                  <thead>
                    <tr>
                      <th>اللون</th>
                      <th class="num">مقاس</th>
                      <th class="num">مطلوب</th>
                      <th class="num">مقصوص</th>
                      <th class="num">متبقي</th>
                      <th class="num">معلق</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lineStats
                      .map(
                        (l) => `<tr>
                          <td class="color-cell">${esc(l.color)}</td>
                          <td class="num">${esc(l.size)}</td>
                          <td class="num">${l.orderedQty}</td>
                          <td class="num num-ok">${l.cutQty}</td>
                          <td class="num ${l.remainingToCut > 0 ? 'num-wn' : ''}">${l.remainingToCut}</td>
                          <td class="num ${l.openHoldQty > 0 ? 'num-bad' : ''}">${l.openHoldQty}</td>
                        </tr>`,
                      )
                      .join('')}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colspan="2">الإجمالي</td>
                      <td class="num">${totalOrdered}</td>
                      <td class="num">${totalCut}</td>
                      <td class="num">${Math.max(0, totalOrdered - totalCut)}</td>
                      <td class="num">${totalOpenHold}</td>
                    </tr>
                  </tfoot>
                </table>`
              : `<p class="empty">${
                  lineStats.length
                    ? 'لم يتم تسجيل عمليات قص بعد.'
                    : 'لا توجد بنود إنتاج بعد.'
                }</p>`;
        } else if (step.type === OrderStepType.WORKSHOP) {
          body = allBatches.length
            ? `<table>
                <thead>
                  <tr>
                    <th>المشغل</th>
                    <th>اللون / المقاس</th>
                    <th class="num">مرسل</th>
                    <th class="num">مستلم</th>
                    <th class="num">متبقي</th>
                    <th class="num">الأجر</th>
                  </tr>
                </thead>
                <tbody>
                  ${allBatches
                    .map((b) => {
                      const rec = b.receipts.reduce(
                        (s, r) => s + r.quantity,
                        0,
                      );
                      const rem = Math.max(0, b.sentQty - rec);
                      return `<tr>
                        <td class="wrap-cell wrap-med">
                          <b>${esc(b.workshop.name)}</b>
                          ${b.note?.trim() ? `<div class="cell-sub">${esc(b.note.trim())}</div>` : ''}
                        </td>
                        <td class="wrap-cell">${esc(b.orderLine.color)} · ${esc(b.orderLine.size)}</td>
                        <td class="num">${b.sentQty}</td>
                        <td class="num num-ok">${rec}</td>
                        <td class="num ${rem > 0 ? 'num-wn' : ''}">${rem}</td>
                        <td class="num">${b.ratePerPieceMinor} ل.س</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="2">الإجمالي</td>
                    <td class="num">${totalWorkshopSent}</td>
                    <td class="num">${totalWorkshopRec}</td>
                    <td class="num">${Math.max(0, totalWorkshopSent - totalWorkshopRec)}</td>
                    <td class="num">—</td>
                  </tr>
                </tfoot>
              </table>`
            : `<p class="empty">لم يتم إرسال دفعات للمشغل بعد.</p>`;
        } else if (
          step.type === OrderStepType.IRONING ||
          step.type === OrderStepType.ACCESSORY_FITTING
        ) {
          const isIron = step.type === OrderStepType.IRONING;
          const totalDone = isIron ? totalIroned : totalFitted;
          body =
            totalDone > 0
              ? `<table>
                  <thead>
                    <tr>
                      <th>اللون</th>
                      <th class="num">مقاس</th>
                      <th class="num">مطلوب</th>
                      <th class="num">من المشغل</th>
                      <th class="num">${isIron ? 'مكوي' : 'مركّب'}</th>
                      <th class="num">متبقي</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lineStats
                      .map((l) => {
                        const doneVal = isIron ? l.ironedQty : l.fittedQty;
                        const remVal = isIron
                          ? l.remainingToIron
                          : l.remainingToFit;
                        return `<tr>
                          <td class="color-cell">${esc(l.color)}</td>
                          <td class="num">${esc(l.size)}</td>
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
                      <td colspan="2">الإجمالي</td>
                      <td class="num">${totalOrdered}</td>
                      <td class="num">${totalWorkshopRec}</td>
                      <td class="num">${totalDone}</td>
                      <td class="num">${Math.max(0, totalOrdered - totalDone)}</td>
                    </tr>
                  </tfoot>
                </table>`
              : `<p class="empty">${
                  lineStats.length
                    ? isIron
                      ? 'لم يتم تسجيل عمليات كوي بعد.'
                      : 'لم يتم تسجيل عمليات تركيب إكسسوارات بعد.'
                    : 'لا توجد بيانات قطع بعد.'
                }</p>`;
        } else if (step.type === OrderStepType.FINAL_CHECK) {
          body =
            totalQcPassed + totalQcRejected > 0
              ? `<table>
                  <thead>
                    <tr>
                      <th>اللون</th>
                      <th class="num">مقاس</th>
                      <th class="num">مطلوب</th>
                      <th class="num">ناجح</th>
                      <th class="num">مرفوض</th>
                      <th class="num">متبقي</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lineStats
                      .map(
                        (l) => `<tr>
                          <td class="color-cell">${esc(l.color)}</td>
                          <td class="num">${esc(l.size)}</td>
                          <td class="num">${l.orderedQty}</td>
                          <td class="num num-ok">${l.qcPassed}</td>
                          <td class="num ${l.qcRejected > 0 ? 'num-bad' : ''}">${l.qcRejected}</td>
                          <td class="num ${l.remainingForQc > 0 ? 'num-wn' : ''}">${l.remainingForQc}</td>
                        </tr>`,
                      )
                      .join('')}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colspan="2">الإجمالي</td>
                      <td class="num">${totalOrdered}</td>
                      <td class="num">${totalQcPassed}</td>
                      <td class="num">${totalQcRejected}</td>
                      <td class="num">${Math.max(0, totalOrdered - totalQcPassed)}</td>
                    </tr>
                  </tfoot>
                </table>`
              : `<p class="empty">${
                  lineStats.length
                    ? 'لم يتم تسجيل عمليات فحص نهائي بعد.'
                    : 'لا توجد بيانات فحص بعد.'
                }</p>`;
        } else if (step.type === OrderStepType.DELIVERY) {
          const deliveriesTable =
            order.deliveries.length > 0
              ? `<div class="sub-heading">سجل التسليمات (${order.deliveries.length})</div>
                 <table>
                   <thead>
                     <tr>
                       <th>التاريخ</th>
                       <th>القطع المسلمة</th>
                       <th>ملاحظة</th>
                     </tr>
                   </thead>
                   <tbody>
                     ${order.deliveries
                       .map((d) => {
                         const itemsText = d.items
                           .map((it) => {
                             const ln = lineMap.get(it.orderLineId);
                             return ln
                               ? `${esc(ln.color)} (${esc(ln.size)}): <b>${it.quantity}</b>`
                               : `${it.quantity} قطعة`;
                           })
                           .join('، ');
                         return `<tr>
                           <td class="wrap-cell">${fmtDate(d.createdAt, true)}</td>
                           <td class="wrap-cell wrap-wide">${itemsText}</td>
                           <td class="wrap-cell wrap-med">${esc(d.note || '—')}</td>
                         </tr>`;
                       })
                       .join('')}
                   </tbody>
                 </table>`
              : '';

          const returnsTable =
            order.returns.length > 0
              ? `<div class="sub-heading">سجل المرتجعات (${order.returns.length})</div>
                 <table>
                   <thead>
                     <tr>
                       <th>التاريخ</th>
                       <th>البنود</th>
                       <th>السبب</th>
                     </tr>
                   </thead>
                   <tbody>
                     ${order.returns
                       .map((r) => {
                         const itemsText = r.items
                           .map((it) => {
                             const ln = lineMap.get(it.orderLineId);
                             return `${ln ? `${esc(ln.color)} (${esc(ln.size)})` : 'بند'}: <b>${it.quantity}</b> (${esc(DISPOSITION_AR[it.disposition])})`;
                           })
                           .join('، ');
                         return `<tr>
                           <td class="wrap-cell">${fmtDate(r.createdAt, true)}</td>
                           <td class="wrap-cell wrap-wide">${itemsText}</td>
                           <td class="wrap-cell wrap-med">${esc(r.reason || '—')}</td>
                         </tr>`;
                       })
                       .join('')}
                   </tbody>
                 </table>`
              : '';

          const summaryTable =
            totalDelivered > 0 || totalReturned > 0
              ? `<table>
                  <thead>
                    <tr>
                      <th>اللون</th>
                      <th class="num">مقاس</th>
                      <th class="num">مطلوب</th>
                      <th class="num">مسلّم</th>
                      <th class="num">متبقي</th>
                      <th class="num">مرتجع</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lineStats
                      .map(
                        (l) => `<tr>
                          <td class="color-cell">${esc(l.color)}</td>
                          <td class="num">${esc(l.size)}</td>
                          <td class="num">${l.orderedQty}</td>
                          <td class="num num-ok">${l.deliveredQty}</td>
                          <td class="num ${l.remainingToDeliver > 0 ? 'num-wn' : ''}">${l.remainingToDeliver}</td>
                          <td class="num ${l.returnedQty > 0 ? 'num-bad' : ''}">${l.returnedQty}</td>
                        </tr>`,
                      )
                      .join('')}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colspan="2">الإجمالي</td>
                      <td class="num">${totalOrdered}</td>
                      <td class="num">${totalDelivered}</td>
                      <td class="num">${Math.max(0, totalOrdered - totalDelivered)}</td>
                      <td class="num">${totalReturned}</td>
                    </tr>
                  </tfoot>
                </table>`
              : '';

          const combined = `${summaryTable}${deliveriesTable}${returnsTable}`;
          body = combined
            ? combined
            : `<p class="empty">${
                lineStats.length
                  ? 'لم يتم تسجيل عمليات تسليم أو مرتجع بعد.'
                  : 'لا توجد بيانات تسليم بعد.'
              }</p>`;
        }

        const stageHolds = order.holds.filter((h) => h.stage === step.type);
        const stageHoldsHtml = stageHolds.length
          ? `<div class="rework-box">${stageHolds
              .map(
                (h) =>
                  `<div class="rework-line">• <b>${esc(h.orderLine.color)} (${esc(h.orderLine.size)})</b> — ${h.quantity} قطعة: ${esc(h.reason)}</div>`,
              )
              .join('')}</div>`
          : '';

        return `<section class="section">
          <div class="section-head">
            <h2>${idx + 1}. ${esc(STEP_LABELS[step.type])}</h2>
            <span class="pill ${statusPillClass(step.status)}">${esc(STATUS_LABELS[step.status])}</span>
          </div>
          ${progress ? renderProgressStrip(progress) : ''}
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
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0F1A2F;
      background: #FFF;
      font-size: 15px;
      line-height: 1.38;
      direction: rtl;
    }
    .photo-hero {
      width: 120px;
      height: 96px;
      border: 1px solid #CFDDF0;
      border-radius: 6px;
      overflow: hidden;
      margin: 4px 0;
    }
    .photo-hero img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .header {
      border: 1px solid #CFDDF0;
      border-top: 3px solid #1D4ED8;
      border-radius: 8px;
      padding: 8px 10px;
      background: #F8F9FD;
      margin-bottom: 8px;
      break-inside: avoid;
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      margin-bottom: 6px;
    }
    .order-num { font-size: 20px; font-weight: 800; color: #1D4ED8; margin: 0; }
    .order-title { font-size: 16px; font-weight: 700; margin-top: 1px; }
    .export-date { font-size: 12.5px; color: #6B7A8F; white-space: nowrap; }
    .info-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .info-box { background: #FFF; border: 1px solid #CFDDF0; border-radius: 6px; padding: 4px 8px; }
    .info-label { font-size: 12px; color: #6B7A8F; display: block; }
    .info-val { font-size: 14.5px; font-weight: 700; }
    .order-note {
      margin-top: 6px;
      padding: 5px 8px;
      background: #FFF;
      border-right: 3px solid #1D4ED8;
      border-radius: 5px;
      color: #4F6178;
      font-size: 13.5px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .repeat-banner {
      margin-top: 6px;
      display: flex;
      align-items: flex-start;
      gap: 6px;
      padding: 5px 8px;
      background: #EEF4FF;
      border: 1px solid #C7D8FA;
      border-radius: 6px;
      color: #1D4ED8;
      font-size: 13.5px;
      break-inside: avoid;
    }
    .repeat-icon { font-size: 15px; line-height: 1.2; }
    .repeat-text { flex: 1; min-width: 0; }
    .repeat-label { font-weight: 800; }
    .repeat-note {
      color: #4F6178;
      font-size: 13px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .section {
      border: 1px solid #CFDDF0;
      border-radius: 8px;
      margin-bottom: 8px;
      overflow: hidden;
    }
    .hold-section { border-color: #C81E1E; }
    .hold-section .section-head { background: #F8E4E4; color: #9F1D25; }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      background: #DBEAFF;
      border-bottom: 1px solid #CFDDF0;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-head h2 { margin: 0; font-size: 16px; font-weight: 800; }
    .step-progress {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      padding: 4px 10px;
      background: #F8F9FD;
      border-bottom: 1px solid #E2EAF5;
      break-inside: avoid;
      break-after: avoid;
    }
    .progress-stats {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .stat-chip {
      font-size: 12.5px;
      padding: 1px 6px;
      border-radius: 5px;
      background: #FFF;
      border: 1px solid #CFDDF0;
      color: #334155;
      font-variant-numeric: tabular-nums;
    }
    .stat-done { background: #E2F3EB; border-color: #B7E4CE; color: #0B6B3B; }
    .stat-rem { background: #FFF1E3; border-color: #F6D2AE; color: #9A4A00; }
    .stat-total { background: #EEF4FF; border-color: #C7D8FA; color: #1D4ED8; }
    .stat-extra { background: #FFF; border-color: #D8E1EE; color: #4F6178; }
    .stat-bad { background: #F8E4E4; border-color: #E5B4B4; color: #9F1D25; }
    .progress-bar-wrap {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 95px;
    }
    .progress-bar-track {
      flex: 1;
      height: 5px;
      background: #E2EAF5;
      border-radius: 999px;
      overflow: hidden;
    }
    .progress-bar-fill {
      height: 100%;
      background: #1D4ED8;
      border-radius: 999px;
    }
    .progress-bar-fill.fill-ok { background: #0F9D58; }
    .progress-pct {
      font-size: 12.5px;
      font-weight: 800;
      color: #1D4ED8;
      min-width: 36px;
      text-align: left;
      font-variant-numeric: tabular-nums;
    }
    .section-body { padding: 6px 10px; }
    .pill { padding: 1px 8px; border-radius: 999px; font-size: 12.5px; font-weight: 700; white-space: nowrap; }
    .pill-ok { background: #E2F3EB; color: #0F9D58; }
    .pill-wn { background: #FFF1E3; color: #b55b00; }
    .pill-bad { background: #F8E4E4; color: #9F1D25; }
    .pill-muted { background: #FFF; color: #6B7A8F; border: 1px solid #CFDDF0; }
    .step-note {
      margin: 5px 10px 0;
      padding: 4px 8px;
      background: #F8F9FD;
      border-radius: 5px;
      color: #334155;
      font-size: 13.5px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .rework-box {
      margin: 5px 10px 0;
      padding: 5px 8px;
      background: #F8E4E4;
      border-radius: 5px;
      color: #9F1D25;
      font-size: 13.5px;
      break-inside: avoid;
    }
    .rework-line {
      overflow-wrap: anywhere;
      word-break: break-word;
      margin-bottom: 2px;
    }
    .rework-line:last-child { margin-bottom: 0; }
    .subcard {
      border: 1px solid #E2EAF5;
      border-radius: 6px;
      padding: 6px 8px;
      margin-bottom: 6px;
      break-inside: avoid;
    }
    .subcard:last-child { margin-bottom: 0; }
    .subcard-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      margin-bottom: 3px;
      font-size: 14px;
    }
    .rolls-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin: 3px 0 5px;
    }
    .rolls-badge {
      font-size: 12px;
      padding: 1px 6px;
      border-radius: 5px;
      background: #F1F5FB;
      border: 1px solid #CFDDF0;
      color: #0F1A2F;
    }
    .rolls-cell {
      vertical-align: middle;
      font-weight: 700;
      color: #1D4ED8;
    }
    .note-line {
      color: #4F6178;
      font-size: 13px;
      margin-bottom: 3px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .note-inline {
      color: #4F6178;
      font-size: 12.5px;
    }
    .files-block {
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px dashed #CFDDF0;
    }
    .file-line {
      font-size: 13px;
      color: #1D4ED8;
      margin-bottom: 2px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .file-line:last-child { margin-bottom: 0; }
    .sub-heading { font-weight: 700; font-size: 13.5px; color: #334155; margin: 6px 0 3px; }
    .photo-grid { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
    .photo-item { width: 72px; height: 60px; border: 1px solid #CFDDF0; border-radius: 5px; overflow: hidden; }
    .photo-item img { width: 100%; height: 100%; object-fit: cover; }

    table {
      width: 100%;
      table-layout: auto;
      border-collapse: collapse;
      margin-top: 3px;
      font-size: 13.5px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td {
      border: 1px solid #CFDDF0;
      padding: 3px 6px;
      text-align: right;
      vertical-align: top;
      white-space: nowrap;
    }
    th {
      background: #F1F5FB;
      color: #334155;
      font-weight: 800;
      font-size: 13px;
    }
    tbody tr:nth-child(even) { background: #FAFBFD; }
    table.grouped-table tbody tr { background: #FFF; }
    table.grouped-table tbody tr.color-group-alt { background: #EEF4FF; }
    tfoot td {
      background: #EEF4FF;
      font-weight: 800;
      color: #0F1A2F;
      border-top: 2px solid #B7CBE8;
    }
    .num {
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .num-ok { color: #0F9D58; font-weight: 700; }
    .num-wn { color: #b55b00; font-weight: 700; }
    .num-bad { color: #C81E1E; font-weight: 700; }
    .color-cell {
      white-space: normal;
      max-width: 130px;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    .wrap-cell {
      white-space: normal;
      line-height: 1.35;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    .wrap-med { max-width: 210px; }
    .wrap-wide { max-width: 270px; }
    .cell-sub {
      margin-top: 1px;
      font-size: 12px;
      color: #6B7A8F;
      line-height: 1.3;
    }
    .empty { margin: 0; color: #6B7A8F; font-size: 13px; }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-top">
      <div>
        <h1 class="order-num">تقرير الطلب ${esc(order.orderNumber)}</h1>
        <div class="order-title">${esc(order.title || 'بدون عنوان')}</div>
      </div>
      <div class="export-date">تاريخ التصدير: ${fmtDate(new Date(), true)}</div>
    </div>
    <div class="info-grid">
<div class="info-box"><span class="info-label">رقم الموديل</span><span class="info-val">${esc(modelCode)}</span></div>      <div class="info-box"><span class="info-label">تاريخ الإنشاء</span><span class="info-val">${fmtDate(order.createdAt)}</span></div>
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
          <div style="width:100%;padding:0 8mm;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-size:10px;color:#6B7A8F;display:flex;justify-content:space-between;align-items:center;" dir="rtl">
            <span>طلب #${esc(order.orderNumber)} · موديل ${esc(modelCode)}</span>
            <span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span>
          </div>`,
        margin: { top: '6mm', bottom: '11mm', left: '6mm', right: '6mm' },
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
