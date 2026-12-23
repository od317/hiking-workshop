import { Injectable } from '@nestjs/common';
import {
  MaterialKind,
  OrderStepStatus,
  OrderStepType,
  SampleStatus,
  StockMovementType,
  WorkshopSection,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReportQueryDto } from './dto/report-query.dto';

const ALL_STEP_TYPES: OrderStepType[] = [
  OrderStepType.PATTERN,
  OrderStepType.SAMPLE,
  OrderStepType.ACCESSORIES,
  OrderStepType.CLOTH,
  OrderStepType.CUTTING,
  OrderStepType.WORKSHOP,
  OrderStepType.IRONING,
  OrderStepType.ACCESSORY_FITTING,
  OrderStepType.FINAL_CHECK,
  OrderStepType.DELIVERY,
];

const VALID_STEP_SET = new Set<string>(ALL_STEP_TYPES);

const STEP_META: Record<
  OrderStepType,
  { label: string; unitLabel: string; kind: 'task' | 'qty' }
> = {
  PATTERN: { label: 'الباترون', unitLabel: 'نسخة', kind: 'task' },
  SAMPLE: { label: 'العينة / المسطرة', unitLabel: 'عينة', kind: 'task' },
  ACCESSORIES: { label: 'تجهيز الإكسسوارات', unitLabel: 'جاهز', kind: 'qty' },
  CLOTH: { label: 'القماش', unitLabel: 'صرف/بند', kind: 'task' },
  CUTTING: { label: 'القص', unitLabel: 'قطعة', kind: 'qty' },
  WORKSHOP: {
    label: 'الخياطة والتجميع',
    unitLabel: 'قطعة مستلمة',
    kind: 'qty',
  },
  IRONING: { label: 'الكوي والامبلاج', unitLabel: 'قطعة', kind: 'qty' },
  ACCESSORY_FITTING: {
    label: 'تركيب الإكسسوارات',
    unitLabel: 'قطعة',
    kind: 'qty',
  },
  FINAL_CHECK: { label: 'الفحص النهائي', unitLabel: 'قطعة ناجحة', kind: 'qty' },
  DELIVERY: { label: 'التسليم والمرتجع', unitLabel: 'قطعة مسلّمة', kind: 'qty' },
};

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const pad2 = (n: number) => String(n).padStart(2, '0');

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseBoundaryDate(
  raw: string | undefined,
  endOfDay: boolean,
): Date | null {
  if (!raw?.trim()) return null;
  const s = raw.trim();
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    const y = Number(ymd[1]);
    const m = Number(ymd[2]) - 1;
    const d = Number(ymd[3]);
    return endOfDay
      ? new Date(y, m, d, 23, 59, 59, 999)
      : new Date(y, m, d, 0, 0, 0, 0);
  }
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return null;
  if (endOfDay) parsed.setHours(23, 59, 59, 999);
  else parsed.setHours(0, 0, 0, 0);
  return parsed;
}

interface ResolvedRange {
  fromDate: Date;
  toDate: Date;
  from: string;
  to: string;
}

interface OrderRef {
  id: string;
  orderNumber: string;
  title: string | null;
  customerName: string;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveRange(dto: ReportQueryDto): ResolvedRange {
    const now = new Date();
    const defaultTo = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999,
    );
    const defaultFrom = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 29,
      0,
      0,
      0,
      0,
    );

    let fromDate = parseBoundaryDate(dto.from, false) ?? defaultFrom;
    let toDate = parseBoundaryDate(dto.to, true) ?? defaultTo;

    if (fromDate > toDate) {
      const tmpStart = new Date(toDate);
      tmpStart.setHours(0, 0, 0, 0);
      const tmpEnd = new Date(fromDate);
      tmpEnd.setHours(23, 59, 59, 999);
      fromDate = tmpStart;
      toDate = tmpEnd;
    }

    return {
      fromDate,
      toDate,
      from: toDateKey(fromDate),
      to: toDateKey(toDate),
    };
  }

  private parseSteps(raw?: string): OrderStepType[] {
    if (!raw?.trim()) return ALL_STEP_TYPES;
    const picked = raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s): s is OrderStepType => VALID_STEP_SET.has(s));
    return picked.length > 0 ? [...new Set(picked)] : ALL_STEP_TYPES;
  }

  // ────────────────────────────────────────────────────────────────────────
  // 1. OVERVIEW + PER-STEP REPORT
  // ────────────────────────────────────────────────────────────────────────
  async getOverview(dto: ReportQueryDto) {
    const range = this.resolveRange(dto);
    const selectedSteps = this.parseSteps(dto.steps);
    const stepSet = new Set(selectedSteps);
    const searchLower = dto.search?.trim().toLowerCase() ?? '';
    const dateFilter = { gte: range.fromDate, lte: range.toDate };

    const [
      completedSteps,
      patterns,
      samples,
      prepRecords,
      prepBatches,
      prepReceipts,
      clothOrderMaterials,
      clothOutMovements,
      cuttingRecords,
      workshopBatches,
      workshopReceipts,
      ironingRecords,
      packagingRecords,
      fittingRecords,
      qualityChecks,
      deliveries,
      returns,
    ] = await Promise.all([
      this.prisma.orderStep.findMany({
        where: {
          status: OrderStepStatus.DONE,
          doneAt: dateFilter,
          order: { deletedAt: null },
          type: { in: selectedSteps },
        },
        select: {
          type: true,
          orderId: true,
          doneAt: true,
          order: {
            select: {
              id: true,
              orderNumber: true,
              title: true,
              customer: { select: { name: true } },
            },
          },
        },
      }),
      stepSet.has(OrderStepType.PATTERN)
        ? this.prisma.pattern.findMany({
            where: {
              deletedAt: null,
              createdAt: dateFilter,
              order: { deletedAt: null },
            },
            select: {
              id: true,
              versionNum: true,
              designerName: true,
              size: true,
              length: true,
              width: true,
              createdAt: true,
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.SAMPLE)
        ? this.prisma.sample.findMany({
            where: {
              deletedAt: null,
              order: { deletedAt: null },
              OR: [{ createdAt: dateFilter }, { decidedAt: dateFilter }],
            },
            select: {
              id: true,
              attemptNum: true,
              status: true,
              performedBy: true,
              createdAt: true,
              decidedAt: true,
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.ACCESSORIES)
        ? this.prisma.accessoryPrepRecord.findMany({
            where: {
              createdAt: dateFilter,
              order: { deletedAt: null },
              orderMaterial: { deletedAt: null },
            },
            select: {
              quantity: true,
              processName: true,
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.ACCESSORIES)
        ? this.prisma.accessoryPrepBatch.findMany({
            where: {
              createdAt: dateFilter,
              order: { deletedAt: null },
              orderMaterial: { deletedAt: null },
            },
            select: {
              sentQty: true,
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.ACCESSORIES)
        ? this.prisma.accessoryPrepReceipt.findMany({
            where: {
              createdAt: dateFilter,
              batch: {
                order: { deletedAt: null },
                orderMaterial: { deletedAt: null },
              },
            },
            select: {
              readyQty: true,
              needsFixQty: true,
              batch: {
                select: {
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.CLOTH)
        ? this.prisma.orderMaterial.findMany({
            where: {
              kind: MaterialKind.FABRIC,
              deletedAt: null,
              createdAt: dateFilter,
              order: { deletedAt: null },
            },
            select: {
              id: true,
              quantity: true,
              unit: true,
              customName: true,
              material: { select: { name: true, unit: true } },
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.CLOTH)
        ? this.prisma.stockMovement.findMany({
            where: {
              type: StockMovementType.OUT,
              createdAt: dateFilter,
              material: { kind: MaterialKind.FABRIC, deletedAt: null },
              OR: [{ orderId: null }, { order: { deletedAt: null } }],
            },
            select: {
              quantity: true,
              material: { select: { name: true, unit: true } },
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.CUTTING)
        ? this.prisma.cuttingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  color: true,
                  size: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.WORKSHOP)
        ? this.prisma.workshopBatch.findMany({
            where: {
              createdAt: dateFilter,
              order: { deletedAt: null },
            },
            select: {
              section: true,
              sentQty: true,
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.WORKSHOP)
        ? this.prisma.workshopBatchReceipt.findMany({
            where: {
              createdAt: dateFilter,
              batch: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              batch: {
                select: {
                  section: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.IRONING)
        ? this.prisma.ironingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.IRONING)
        ? this.prisma.packagingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.ACCESSORY_FITTING)
        ? this.prisma.accessoryFittingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.FINAL_CHECK)
        ? this.prisma.qualityCheck.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              passedQty: true,
              rejectedQty: true,
              orderLine: {
                select: {
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.DELIVERY)
        ? this.prisma.delivery.findMany({
            where: {
              createdAt: dateFilter,
              order: { deletedAt: null },
            },
            select: {
              items: { select: { quantity: true } },
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.DELIVERY)
        ? this.prisma.return.findMany({
            where: {
              createdAt: dateFilter,
              order: { deletedAt: null },
            },
            select: {
              items: { select: { quantity: true } },
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const matchesOrder = (o: OrderRef) => {
      if (!searchLower) return true;
      return (
        o.orderNumber.toLowerCase().includes(searchLower) ||
        (o.title ?? '').toLowerCase().includes(searchLower) ||
        o.customerName.toLowerCase().includes(searchLower)
      );
    };

    const toRef = (o: {
      id: string;
      orderNumber: string;
      title: string | null;
      customer: { name: string };
    }): OrderRef => ({
      id: o.id,
      orderNumber: o.orderNumber,
      title: o.title,
      customerName: o.customer.name,
    });

    type ModelRowAcc = {
      order: OrderRef;
      primaryQty: number;
      secondaryQty: number;
      tertiaryQty: number;
      recordsCount: number;
      stepDoneInRange: boolean;
      summaryParts: string[];
    };

    const doneByStep = new Map<OrderStepType, Set<string>>();
    for (const st of completedSteps) {
      const ref = toRef(st.order);
      if (!matchesOrder(ref)) continue;
      const set = doneByStep.get(st.type) ?? new Set<string>();
      set.add(st.orderId);
      doneByStep.set(st.type, set);
    }

    const activeOrderIds = new Set<string>();

    const buildStepReport = (type: OrderStepType) => {
      const meta = STEP_META[type];
      const byOrder = new Map<string, ModelRowAcc>();
      const doneSet = doneByStep.get(type) ?? new Set<string>();

      const touch = (ref: OrderRef): ModelRowAcc | null => {
        if (!matchesOrder(ref)) return null;
        activeOrderIds.add(ref.id);
        let entry = byOrder.get(ref.id);
        if (!entry) {
          entry = {
            order: ref,
            primaryQty: 0,
            secondaryQty: 0,
            tertiaryQty: 0,
            recordsCount: 0,
            stepDoneInRange: doneSet.has(ref.id),
            summaryParts: [],
          };
          byOrder.set(ref.id, entry);
        }
        return entry;
      };

      let primaryTotal = 0;
      let secondaryTotal = 0;
      let tertiaryTotal = 0;
      let secondaryLabel: string | null = null;
      let tertiaryLabel: string | null = null;

      switch (type) {
        case OrderStepType.PATTERN: {
          for (const p of patterns) {
            const entry = touch(toRef(p.order));
            if (!entry) continue;
            entry.primaryQty += 1;
            entry.recordsCount += 1;
            const dims = [
              p.size ? `قياس ${p.size}` : null,
              p.length != null ? `طول ${Number(p.length)}` : null,
              p.width != null ? `عرض ${Number(p.width)}` : null,
            ]
              .filter(Boolean)
              .join(' · ');
            entry.summaryParts.push(
              `v${p.versionNum}${p.designerName ? ` (${p.designerName})` : ''}${dims ? ` — ${dims}` : ''}`,
            );
            primaryTotal += 1;
          }
          break;
        }
        case OrderStepType.SAMPLE: {
          secondaryLabel = 'مقبولة';
          tertiaryLabel = 'مرفوضة';
          for (const s of samples) {
            const entry = touch(toRef(s.order));
            if (!entry) continue;
            entry.primaryQty += 1;
            entry.recordsCount += 1;
            primaryTotal += 1;
            if (s.status === SampleStatus.APPROVED) {
              entry.secondaryQty += 1;
              secondaryTotal += 1;
            } else if (s.status === SampleStatus.REJECTED) {
              entry.tertiaryQty += 1;
              tertiaryTotal += 1;
            }
          }
          for (const entry of byOrder.values()) {
            const parts: string[] = [];
            if (entry.secondaryQty > 0)
              parts.push(`مقبولة: ${entry.secondaryQty}`);
            if (entry.tertiaryQty > 0)
              parts.push(`مرفوضة: ${entry.tertiaryQty}`);
            if (parts.length) entry.summaryParts.push(parts.join(' · '));
          }
          break;
        }
        case OrderStepType.ACCESSORIES: {
          secondaryLabel = 'مرسل للتجهيز';
          tertiaryLabel = 'يحتاج تعديل';
          for (const r of prepRecords) {
            const entry = touch(toRef(r.order));
            if (!entry) continue;
            const q = Number(r.quantity || 0);
            entry.primaryQty = round3(entry.primaryQty + q);
            entry.recordsCount += 1;
            primaryTotal = round3(primaryTotal + q);
          }
          for (const b of prepBatches) {
            const entry = touch(toRef(b.order));
            if (!entry) continue;
            const q = Number(b.sentQty || 0);
            entry.secondaryQty = round3(entry.secondaryQty + q);
            entry.recordsCount += 1;
            secondaryTotal = round3(secondaryTotal + q);
          }
          for (const rec of prepReceipts) {
            const entry = touch(toRef(rec.batch.order));
            if (!entry) continue;
            const ready = Number(rec.readyQty || 0);
            const fix = Number(rec.needsFixQty || 0);
            entry.primaryQty = round3(entry.primaryQty + ready);
            entry.tertiaryQty = round3(entry.tertiaryQty + fix);
            entry.recordsCount += 1;
            primaryTotal = round3(primaryTotal + ready);
            tertiaryTotal = round3(tertiaryTotal + fix);
          }
          for (const entry of byOrder.values()) {
            const parts: string[] = [];
            if (entry.secondaryQty > 0)
              parts.push(`مرسل: ${entry.secondaryQty}`);
            if (entry.tertiaryQty > 0)
              parts.push(`تعديل: ${entry.tertiaryQty}`);
            if (parts.length) entry.summaryParts.push(parts.join(' · '));
          }
          break;
        }
        case OrderStepType.CLOTH: {
          secondaryLabel = 'كمية مسحوبة';
          for (const om of clothOrderMaterials) {
            const entry = touch(toRef(om.order));
            if (!entry) continue;
            entry.primaryQty += 1;
            entry.recordsCount += 1;
            primaryTotal += 1;
            const name = om.material?.name ?? om.customName ?? 'قماش';
            entry.summaryParts.push(name);
          }
          for (const mv of clothOutMovements) {
            const q = Number(mv.quantity || 0);
            secondaryTotal = round3(secondaryTotal + q);
            if (!mv.order) continue;
            const entry = touch(toRef(mv.order));
            if (!entry) continue;
            entry.secondaryQty = round3(entry.secondaryQty + q);
            entry.recordsCount += 1;
          }
          for (const entry of byOrder.values()) {
            const uniqueNames = [...new Set(entry.summaryParts)];
            entry.summaryParts = [];
            if (uniqueNames.length)
              entry.summaryParts.push(uniqueNames.join('، '));
            if (entry.secondaryQty > 0) {
              entry.summaryParts.push(`سحب مخزون: ${entry.secondaryQty}`);
            }
          }
          break;
        }
        case OrderStepType.CUTTING: {
          for (const c of cuttingRecords) {
            const entry = touch(toRef(c.orderLine.order));
            if (!entry) continue;
            entry.primaryQty += c.quantity;
            entry.recordsCount += 1;
            primaryTotal += c.quantity;
          }
          break;
        }
        case OrderStepType.WORKSHOP: {
          secondaryLabel = 'مرسل للمشاغل';
          tertiaryLabel = 'عراوي مستلم';
          for (const b of workshopBatches) {
            const entry = touch(toRef(b.order));
            if (!entry) continue;
            entry.secondaryQty += b.sentQty;
            entry.recordsCount += 1;
            secondaryTotal += b.sentQty;
          }
          for (const r of workshopReceipts) {
            const entry = touch(toRef(r.batch.order));
            if (!entry) continue;
            entry.primaryQty += r.quantity;
            entry.recordsCount += 1;
            primaryTotal += r.quantity;
            if (r.batch.section === WorkshopSection.BUTTONHOLES) {
              entry.tertiaryQty += r.quantity;
              tertiaryTotal += r.quantity;
            }
          }
          for (const entry of byOrder.values()) {
            const parts: string[] = [];
            if (entry.secondaryQty > 0)
              parts.push(`مرسل: ${entry.secondaryQty}`);
            if (entry.tertiaryQty > 0)
              parts.push(`عراوي: ${entry.tertiaryQty}`);
            if (parts.length) entry.summaryParts.push(parts.join(' · '));
          }
          break;
        }
        case OrderStepType.IRONING: {
          secondaryLabel = 'مكوي';
          tertiaryLabel = 'امبلاج';
          for (const r of ironingRecords) {
            const entry = touch(toRef(r.orderLine.order));
            if (!entry) continue;
            entry.primaryQty += r.quantity;
            entry.secondaryQty += r.quantity;
            entry.recordsCount += 1;
            primaryTotal += r.quantity;
            secondaryTotal += r.quantity;
          }
          for (const r of packagingRecords) {
            const entry = touch(toRef(r.orderLine.order));
            if (!entry) continue;
            entry.primaryQty += r.quantity;
            entry.tertiaryQty += r.quantity;
            entry.recordsCount += 1;
            primaryTotal += r.quantity;
            tertiaryTotal += r.quantity;
          }
          for (const entry of byOrder.values()) {
            const parts: string[] = [];
            if (entry.secondaryQty > 0)
              parts.push(`كوي: ${entry.secondaryQty}`);
            if (entry.tertiaryQty > 0)
              parts.push(`امبلاج: ${entry.tertiaryQty}`);
            if (parts.length) entry.summaryParts.push(parts.join(' · '));
          }
          break;
        }
        case OrderStepType.ACCESSORY_FITTING: {
          for (const r of fittingRecords) {
            const entry = touch(toRef(r.orderLine.order));
            if (!entry) continue;
            entry.primaryQty += r.quantity;
            entry.recordsCount += 1;
            primaryTotal += r.quantity;
          }
          break;
        }
        case OrderStepType.FINAL_CHECK: {
          secondaryLabel = 'مرفوض';
          for (const q of qualityChecks) {
            const entry = touch(toRef(q.orderLine.order));
            if (!entry) continue;
            entry.primaryQty += q.passedQty;
            entry.secondaryQty += q.rejectedQty;
            entry.recordsCount += 1;
            primaryTotal += q.passedQty;
            secondaryTotal += q.rejectedQty;
          }
          for (const entry of byOrder.values()) {
            if (entry.secondaryQty > 0) {
              entry.summaryParts.push(`مرفوض: ${entry.secondaryQty}`);
            }
          }
          break;
        }
        case OrderStepType.DELIVERY: {
          secondaryLabel = 'مرتجع';
          for (const d of deliveries) {
            const qty = d.items.reduce((s, it) => s + it.quantity, 0);
            if (qty <= 0) continue;
            const entry = touch(toRef(d.order));
            if (!entry) continue;
            entry.primaryQty += qty;
            entry.recordsCount += 1;
            primaryTotal += qty;
          }
          for (const r of returns) {
            const qty = r.items.reduce((s, it) => s + it.quantity, 0);
            if (qty <= 0) continue;
            const entry = touch(toRef(r.order));
            if (!entry) continue;
            entry.secondaryQty += qty;
            entry.recordsCount += 1;
            secondaryTotal += qty;
          }
          for (const entry of byOrder.values()) {
            if (entry.secondaryQty > 0) {
              entry.summaryParts.push(`مرتجع: ${entry.secondaryQty}`);
            }
          }
          break;
        }
      }

      // Include orders where the step itself was marked DONE in range even if no child rows were created in range
      for (const st of completedSteps) {
        if (st.type !== type) continue;
        const entry = touch(toRef(st.order));
        if (entry) entry.stepDoneInRange = true;
      }

      const models = [...byOrder.values()]
        .map((m) => ({
          orderId: m.order.id,
          orderNumber: m.order.orderNumber,
          title: m.order.title,
          customerName: m.order.customerName,
          primaryQty: m.primaryQty,
          secondaryQty: m.secondaryQty,
          tertiaryQty: m.tertiaryQty,
          recordsCount: m.recordsCount,
          stepDoneInRange: m.stepDoneInRange,
          summary: m.summaryParts.join(' · ') || null,
        }))
        .sort(
          (a, b) =>
            b.primaryQty - a.primaryQty ||
            b.secondaryQty - a.secondaryQty ||
            a.orderNumber.localeCompare(b.orderNumber),
        );

      return {
        step: type,
        label: meta.label,
        unitLabel: meta.unitLabel,
        kind: meta.kind,
        primaryTotal,
        secondaryTotal,
        secondaryLabel,
        tertiaryTotal,
        tertiaryLabel,
        stepsCompletedCount: doneSet.size,
        modelsCount: models.length,
        models,
      };
    };

    const steps = selectedSteps.map(buildStepReport);

    const stepByType = new Map(steps.map((s) => [s.step, s]));

    return {
      range: { from: range.from, to: range.to },
      selectedSteps,
      kpis: {
        activeModelsCount: activeOrderIds.size,
        stepsCompletedCount: completedSteps.length,
        cutPieces: stepByType.get(OrderStepType.CUTTING)?.primaryTotal ?? 0,
        workshopReceivedPieces:
          stepByType.get(OrderStepType.WORKSHOP)?.primaryTotal ?? 0,
        ironedAndPackagedPieces:
          stepByType.get(OrderStepType.IRONING)?.primaryTotal ?? 0,
        deliveredPieces:
          stepByType.get(OrderStepType.DELIVERY)?.primaryTotal ?? 0,
      },
      steps,
    };
  }

  // ────────────────────────────────────────────────────────────────────────
  // 2. FABRICS REPORT (MATERIAL CONSUMED + PIECES PRODUCED)
  // ────────────────────────────────────────────────────────────────────────
  async getFabricsReport(dto: ReportQueryDto) {
    const range = this.resolveRange(dto);
    const selectedSteps = this.parseSteps(dto.steps);
    const stepSet = new Set(selectedSteps);
    const searchLower = dto.search?.trim().toLowerCase() ?? '';
    const fabricKeyFilter = dto.fabricKey?.trim() || null;
    const dateFilter = { gte: range.fromDate, lte: range.toDate };

    // 1) Fetch stock movements (OUT) for fabrics in range + all production events in range
    const [
      outMovements,
      newOrderFabrics,
      cuttingRecords,
      workshopReceipts,
      ironingRecords,
      packagingRecords,
      fittingRecords,
      qualityChecks,
      deliveries,
    ] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where: {
          type: StockMovementType.OUT,
          createdAt: dateFilter,
          material: { kind: MaterialKind.FABRIC, deletedAt: null },
          OR: [{ orderId: null }, { order: { deletedAt: null } }],
        },
        select: {
          id: true,
          materialId: true,
          quantity: true,
          orderId: true,
          note: true,
          createdAt: true,
          material: {
            select: { id: true, name: true, unit: true, supplier: true },
          },
          variant: { select: { id: true, color: true } },
          order: {
            select: {
              id: true,
              orderNumber: true,
              title: true,
              customer: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.orderMaterial.findMany({
        where: {
          kind: MaterialKind.FABRIC,
          deletedAt: null,
          createdAt: dateFilter,
          order: { deletedAt: null },
        },
        select: {
          id: true,
          orderId: true,
          materialId: true,
          customName: true,
          customColor: true,
          quantity: true,
          unit: true,
          material: {
            select: { id: true, name: true, unit: true, supplier: true },
          },
          breakdowns: {
            select: { color: true, stockUsedQty: true, quantity: true },
          },
          order: {
            select: {
              id: true,
              orderNumber: true,
              title: true,
              customer: { select: { name: true } },
            },
          },
        },
      }),
      stepSet.has(OrderStepType.CUTTING)
        ? this.prisma.cuttingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  orderId: true,
                  color: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.WORKSHOP)
        ? this.prisma.workshopBatchReceipt.findMany({
            where: {
              createdAt: dateFilter,
              batch: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              batch: {
                select: {
                  orderId: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                  orderLine: { select: { color: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.IRONING)
        ? this.prisma.ironingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  orderId: true,
                  color: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.IRONING)
        ? this.prisma.packagingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  orderId: true,
                  color: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.ACCESSORY_FITTING)
        ? this.prisma.accessoryFittingRecord.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              quantity: true,
              orderLine: {
                select: {
                  orderId: true,
                  color: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.FINAL_CHECK)
        ? this.prisma.qualityCheck.findMany({
            where: {
              createdAt: dateFilter,
              orderLine: { order: { deletedAt: null } },
            },
            select: {
              passedQty: true,
              orderLine: {
                select: {
                  orderId: true,
                  color: true,
                  order: {
                    select: {
                      id: true,
                      orderNumber: true,
                      title: true,
                      customer: { select: { name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      stepSet.has(OrderStepType.DELIVERY)
        ? this.prisma.delivery.findMany({
            where: {
              createdAt: dateFilter,
              order: { deletedAt: null },
            },
            select: {
              orderId: true,
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                  title: true,
                  customer: { select: { name: true } },
                },
              },
              items: {
                select: {
                  quantity: true,
                  orderLine: { select: { color: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    // 2) Gather every orderId that had production activity in range so we can map lines -> fabrics
    const touchedOrderIds = new Set<string>();
    for (const c of cuttingRecords) touchedOrderIds.add(c.orderLine.orderId);
    for (const r of workshopReceipts) touchedOrderIds.add(r.batch.orderId);
    for (const r of ironingRecords) touchedOrderIds.add(r.orderLine.orderId);
    for (const r of packagingRecords) touchedOrderIds.add(r.orderLine.orderId);
    for (const r of fittingRecords) touchedOrderIds.add(r.orderLine.orderId);
    for (const q of qualityChecks) touchedOrderIds.add(q.orderLine.orderId);
    for (const d of deliveries) touchedOrderIds.add(d.orderId);

    const orderFabrics =
      touchedOrderIds.size > 0
        ? await this.prisma.orderMaterial.findMany({
            where: {
              orderId: { in: [...touchedOrderIds] },
              kind: MaterialKind.FABRIC,
              deletedAt: null,
            },
            select: {
              id: true,
              orderId: true,
              materialId: true,
              customName: true,
              unit: true,
              material: {
                select: { id: true, name: true, unit: true, supplier: true },
              },
              breakdowns: { select: { color: true } },
            },
          })
        : [];

    type FabricLink = {
      fabricKey: string;
      materialId: string | null;
      name: string;
      unit: string;
      supplier: string | null;
      colors: Set<string>;
    };

    const makeFabricKey = (materialId: string | null, name: string) =>
      materialId ? `mat:${materialId}` : `custom:${name.trim().toLowerCase()}`;

    const linksByOrder = new Map<string, FabricLink[]>();
    for (const om of orderFabrics) {
      const name = (om.material?.name ?? om.customName ?? 'قماش').trim();
      const link: FabricLink = {
        fabricKey: makeFabricKey(om.materialId ?? null, name),
        materialId: om.materialId ?? null,
        name,
        unit: om.material?.unit ?? om.unit,
        supplier: om.material?.supplier ?? null,
        colors: new Set(
          om.breakdowns
            .map((b) => b.color.trim().toLowerCase())
            .filter(Boolean),
        ),
      };
      const list = linksByOrder.get(om.orderId) ?? [];
      list.push(link);
      linksByOrder.set(om.orderId, list);
    }

    const resolveFabricsForLine = (
      orderId: string,
      color: string,
    ): FabricLink[] => {
      const links = linksByOrder.get(orderId);
      if (!links || links.length === 0) return [];
      if (links.length === 1) return links;
      const colorKey = color.trim().toLowerCase();
      const matched = links.filter(
        (l) => l.colors.size === 0 || l.colors.has(colorKey),
      );
      return matched.length > 0 ? matched : [links[0]];
    };

    type FabricColorAcc = {
      color: string;
      consumedQty: number;
      cutQty: number;
      workshopReceivedQty: number;
      ironedQty: number;
      packagedQty: number;
      fittedQty: number;
      qcPassedQty: number;
      deliveredQty: number;
    };

    type FabricModelAcc = {
      order: OrderRef;
      consumedQty: number;
      cutQty: number;
      workshopReceivedQty: number;
      ironedQty: number;
      packagedQty: number;
      fittedQty: number;
      qcPassedQty: number;
      deliveredQty: number;
      colors: Set<string>;
    };

    type FabricAcc = {
      fabricKey: string;
      materialId: string | null;
      name: string;
      unit: string;
      supplier: string | null;
      consumedQty: number;
      cutQty: number;
      workshopReceivedQty: number;
      ironedQty: number;
      packagedQty: number;
      fittedQty: number;
      qcPassedQty: number;
      deliveredQty: number;
      byColor: Map<string, FabricColorAcc>;
      byOrder: Map<string, FabricModelAcc>;
    };

    const fabricMap = new Map<string, FabricAcc>();

    const getOrCreateFabric = (info: {
      fabricKey: string;
      materialId: string | null;
      name: string;
      unit: string;
      supplier: string | null;
    }): FabricAcc => {
      let f = fabricMap.get(info.fabricKey);
      if (!f) {
        f = {
          ...info,
          consumedQty: 0,
          cutQty: 0,
          workshopReceivedQty: 0,
          ironedQty: 0,
          packagedQty: 0,
          fittedQty: 0,
          qcPassedQty: 0,
          deliveredQty: 0,
          byColor: new Map(),
          byOrder: new Map(),
        };
        fabricMap.set(info.fabricKey, f);
      }
      return f;
    };

    const touchColor = (
      f: FabricAcc,
      rawColor?: string | null,
    ): FabricColorAcc => {
      const label = rawColor?.trim() || 'افتراضي';
      const k = label.toLowerCase();
      let c = f.byColor.get(k);
      if (!c) {
        c = {
          color: label,
          consumedQty: 0,
          cutQty: 0,
          workshopReceivedQty: 0,
          ironedQty: 0,
          packagedQty: 0,
          fittedQty: 0,
          qcPassedQty: 0,
          deliveredQty: 0,
        };
        f.byColor.set(k, c);
      }
      return c;
    };

    const touchOrder = (f: FabricAcc, ref: OrderRef): FabricModelAcc => {
      let m = f.byOrder.get(ref.id);
      if (!m) {
        m = {
          order: ref,
          consumedQty: 0,
          cutQty: 0,
          workshopReceivedQty: 0,
          ironedQty: 0,
          packagedQty: 0,
          fittedQty: 0,
          qcPassedQty: 0,
          deliveredQty: 0,
          colors: new Set(),
        };
        f.byOrder.set(ref.id, m);
      }
      return m;
    };

    // 3) Apply stock consumption (when CLOTH is included or no restrictive step filter excludes it)
    const includeConsumption =
      stepSet.has(OrderStepType.CLOTH) ||
      selectedSteps.length === ALL_STEP_TYPES.length;
    const movementsOrderKeys = new Set<string>();

    if (includeConsumption) {
      for (const mv of outMovements) {
        const qty = Number(mv.quantity || 0);
        if (qty <= 0) continue;
        const f = getOrCreateFabric({
          fabricKey: makeFabricKey(mv.materialId, mv.material.name),
          materialId: mv.materialId,
          name: mv.material.name,
          unit: mv.material.unit,
          supplier: mv.material.supplier,
        });
        f.consumedQty = round3(f.consumedQty + qty);
        const col = touchColor(f, mv.variant?.color);
        col.consumedQty = round3(col.consumedQty + qty);

        if (mv.order) {
          movementsOrderKeys.add(`${mv.order.id}:${f.fabricKey}`);
          const ord = touchOrder(f, {
            id: mv.order.id,
            orderNumber: mv.order.orderNumber,
            title: mv.order.title,
            customerName: mv.order.customer.name,
          });
          ord.consumedQty = round3(ord.consumedQty + qty);
          if (mv.variant?.color) ord.colors.add(mv.variant.color);
        }
      }

      // Include custom fabrics (not linked to catalog stock movements) added in range
      for (const om of newOrderFabrics) {
        const name = (om.material?.name ?? om.customName ?? 'قماش').trim();
        const key = makeFabricKey(om.materialId ?? null, name);
        if (movementsOrderKeys.has(`${om.orderId}:${key}`)) continue;

        // Only count as consumption when it's a custom fabric OR stockUsedQty was logged without a StockMovement
        const breakdownUsed = om.breakdowns.reduce(
          (s, b) => s + Number(b.stockUsedQty || 0),
          0,
        );
        const qty = !om.materialId ? Number(om.quantity || 0) : breakdownUsed;
        if (qty <= 0) continue;

        const f = getOrCreateFabric({
          fabricKey: key,
          materialId: om.materialId ?? null,
          name,
          unit: om.material?.unit ?? om.unit,
          supplier: om.material?.supplier ?? null,
        });
        f.consumedQty = round3(f.consumedQty + qty);
        const ord = touchOrder(f, {
          id: om.order.id,
          orderNumber: om.order.orderNumber,
          title: om.order.title,
          customerName: om.order.customer.name,
        });
        ord.consumedQty = round3(ord.consumedQty + qty);
        if (om.breakdowns.length > 0) {
          for (const b of om.breakdowns) {
            const bQty = Number(b.stockUsedQty || 0);
            if (bQty > 0) {
              const col = touchColor(f, b.color);
              col.consumedQty = round3(col.consumedQty + bQty);
              ord.colors.add(b.color);
            }
          }
        } else {
          const col = touchColor(f, om.customColor);
          col.consumedQty = round3(col.consumedQty + qty);
        }
      }
    }

    // 4) Apply pieces per step onto matching fabrics
    type PieceField =
      | 'cutQty'
      | 'workshopReceivedQty'
      | 'ironedQty'
      | 'packagedQty'
      | 'fittedQty'
      | 'qcPassedQty'
      | 'deliveredQty';

    const applyPiece = (
      order: {
        id: string;
        orderNumber: string;
        title: string | null;
        customer: { name: string };
      },
      color: string,
      field: PieceField,
      qty: number,
    ) => {
      if (qty === 0) return;
      const links = resolveFabricsForLine(order.id, color);
      const ref: OrderRef = {
        id: order.id,
        orderNumber: order.orderNumber,
        title: order.title,
        customerName: order.customer.name,
      };
      for (const link of links) {
        const f = getOrCreateFabric(link);
        f[field] += qty;
        const col = touchColor(f, color);
        col[field] += qty;
        const ord = touchOrder(f, ref);
        ord[field] += qty;
        ord.colors.add(color);
      }
    };

    for (const c of cuttingRecords) {
      applyPiece(c.orderLine.order, c.orderLine.color, 'cutQty', c.quantity);
    }
    for (const r of workshopReceipts) {
      applyPiece(
        r.batch.order,
        r.batch.orderLine.color,
        'workshopReceivedQty',
        r.quantity,
      );
    }
    for (const r of ironingRecords) {
      applyPiece(r.orderLine.order, r.orderLine.color, 'ironedQty', r.quantity);
    }
    for (const r of packagingRecords) {
      applyPiece(
        r.orderLine.order,
        r.orderLine.color,
        'packagedQty',
        r.quantity,
      );
    }
    for (const r of fittingRecords) {
      applyPiece(r.orderLine.order, r.orderLine.color, 'fittedQty', r.quantity);
    }
    for (const q of qualityChecks) {
      applyPiece(
        q.orderLine.order,
        q.orderLine.color,
        'qcPassedQty',
        q.passedQty,
      );
    }
    for (const d of deliveries) {
      for (const it of d.items) {
        applyPiece(d.order, it.orderLine.color, 'deliveredQty', it.quantity);
      }
    }

    const fabrics = [...fabricMap.values()]
      .filter((f) => {
        if (fabricKeyFilter && f.fabricKey !== fabricKeyFilter) return false;
        if (!searchLower) return true;
        return (
          f.name.toLowerCase().includes(searchLower) ||
          (f.supplier ?? '').toLowerCase().includes(searchLower) ||
          [...f.byOrder.values()].some(
            (m) =>
              m.order.orderNumber.toLowerCase().includes(searchLower) ||
              (m.order.title ?? '').toLowerCase().includes(searchLower),
          )
        );
      })
      .map((f) => ({
        fabricKey: f.fabricKey,
        materialId: f.materialId,
        name: f.name,
        unit: f.unit,
        supplier: f.supplier,
        consumedQty: f.consumedQty,
        cutQty: f.cutQty,
        workshopReceivedQty: f.workshopReceivedQty,
        ironedQty: f.ironedQty,
        packagedQty: f.packagedQty,
        fittedQty: f.fittedQty,
        qcPassedQty: f.qcPassedQty,
        deliveredQty: f.deliveredQty,
        modelsCount: f.byOrder.size,
        colors: [...f.byColor.values()].sort(
          (a, b) =>
            b.cutQty - a.cutQty ||
            b.consumedQty - a.consumedQty ||
            a.color.localeCompare(b.color, 'ar'),
        ),
        models: [...f.byOrder.values()]
          .map((m) => ({
            orderId: m.order.id,
            orderNumber: m.order.orderNumber,
            title: m.order.title,
            customerName: m.order.customerName,
            consumedQty: m.consumedQty,
            cutQty: m.cutQty,
            workshopReceivedQty: m.workshopReceivedQty,
            ironedQty: m.ironedQty,
            packagedQty: m.packagedQty,
            fittedQty: m.fittedQty,
            qcPassedQty: m.qcPassedQty,
            deliveredQty: m.deliveredQty,
            colors: [...m.colors],
          }))
          .sort(
            (a, b) =>
              b.cutQty - a.cutQty ||
              b.consumedQty - a.consumedQty ||
              a.orderNumber.localeCompare(b.orderNumber),
          ),
      }))
      .sort(
        (a, b) =>
          b.cutQty - a.cutQty ||
          b.consumedQty - a.consumedQty ||
          a.name.localeCompare(b.name, 'ar'),
      );

    return {
      range: { from: range.from, to: range.to },
      selectedSteps,
      totals: {
        fabricsCount: fabrics.length,
        totalCutPieces: fabrics.reduce((s, f) => s + f.cutQty, 0),
        totalWorkshopReceived: fabrics.reduce(
          (s, f) => s + f.workshopReceivedQty,
          0,
        ),
        totalDelivered: fabrics.reduce((s, f) => s + f.deliveredQty, 0),
      },
      fabrics,
    };
  }

  // ────────────────────────────────────────────────────────────────────────
  // 3. WORKSHOPS REPORT (ALL STEPS, ALL MODELS — COUNTS ONLY, NO FINANCIALS)
  // ────────────────────────────────────────────────────────────────────────
  async getWorkshopsReport(dto: ReportQueryDto) {
    const range = this.resolveRange(dto);
    const selectedSteps = this.parseSteps(dto.steps);
    const stepSet = new Set(selectedSteps);
    const searchLower = dto.search?.trim().toLowerCase() ?? '';
    const workshopIdFilter = dto.workshopId?.trim() || undefined;
    const dateFilter = { gte: range.fromDate, lte: range.toDate };

    const includeWorkshopStep = stepSet.has(OrderStepType.WORKSHOP);
    const includeAccessoriesStep = stepSet.has(OrderStepType.ACCESSORIES);

    const [workshopBatches, workshopReceipts, accBatches, accReceipts] =
      await Promise.all([
        includeWorkshopStep
          ? this.prisma.workshopBatch.findMany({
              where: {
                createdAt: dateFilter,
                ...(workshopIdFilter ? { workshopId: workshopIdFilter } : {}),
                order: { deletedAt: null },
                workshop: { deletedAt: null },
              },
              select: {
                id: true,
                workshopId: true,
                section: true,
                sentQty: true,
                createdAt: true,
                workshop: { select: { id: true, name: true, phone: true } },
                order: {
                  select: {
                    id: true,
                    orderNumber: true,
                    title: true,
                    customer: { select: { name: true } },
                  },
                },
                orderLine: { select: { color: true, size: true } },
              },
            })
          : Promise.resolve([]),
        includeWorkshopStep
          ? this.prisma.workshopBatchReceipt.findMany({
              where: {
                createdAt: dateFilter,
                batch: {
                  ...(workshopIdFilter ? { workshopId: workshopIdFilter } : {}),
                  order: { deletedAt: null },
                  workshop: { deletedAt: null },
                },
              },
              select: {
                id: true,
                quantity: true,
                createdAt: true,
                batch: {
                  select: {
                    workshopId: true,
                    section: true,
                    workshop: { select: { id: true, name: true, phone: true } },
                    order: {
                      select: {
                        id: true,
                        orderNumber: true,
                        title: true,
                        customer: { select: { name: true } },
                      },
                    },
                    orderLine: { select: { color: true, size: true } },
                  },
                },
              },
            })
          : Promise.resolve([]),
        includeAccessoriesStep
          ? this.prisma.accessoryPrepBatch.findMany({
              where: {
                createdAt: dateFilter,
                ...(workshopIdFilter ? { workshopId: workshopIdFilter } : {}),
                order: { deletedAt: null },
                orderMaterial: { deletedAt: null },
                workshop: { deletedAt: null },
              },
              select: {
                id: true,
                workshopId: true,
                processName: true,
                accessoryColor: true,
                clothColor: true,
                sentQty: true,
                createdAt: true,
                workshop: { select: { id: true, name: true, phone: true } },
                order: {
                  select: {
                    id: true,
                    orderNumber: true,
                    title: true,
                    customer: { select: { name: true } },
                  },
                },
                orderMaterial: {
                  select: {
                    customName: true,
                    unit: true,
                    material: { select: { name: true, unit: true } },
                  },
                },
              },
            })
          : Promise.resolve([]),
        includeAccessoriesStep
          ? this.prisma.accessoryPrepReceipt.findMany({
              where: {
                createdAt: dateFilter,
                batch: {
                  ...(workshopIdFilter ? { workshopId: workshopIdFilter } : {}),
                  order: { deletedAt: null },
                  orderMaterial: { deletedAt: null },
                  workshop: { deletedAt: null },
                },
              },
              select: {
                id: true,
                readyQty: true,
                needsFixQty: true,
                createdAt: true,
                batch: {
                  select: {
                    workshopId: true,
                    processName: true,
                    accessoryColor: true,
                    clothColor: true,
                    workshop: { select: { id: true, name: true, phone: true } },
                    order: {
                      select: {
                        id: true,
                        orderNumber: true,
                        title: true,
                        customer: { select: { name: true } },
                      },
                    },
                    orderMaterial: {
                      select: {
                        customName: true,
                        unit: true,
                        material: { select: { name: true, unit: true } },
                      },
                    },
                  },
                },
              },
            })
          : Promise.resolve([]),
      ]);

    type ActivityLineAcc = {
      key: string;
      stage: 'SEWING' | 'BUTTONHOLES' | 'ACCESSORY_PREP';
      stageLabel: string;
      itemLabel: string;
      unit: string;
      sentQty: number;
      receivedQty: number;
      needsFixQty: number;
    };

    type WorkshopModelAcc = {
      order: OrderRef;
      sewingSent: number;
      sewingReceived: number;
      buttonholesSent: number;
      buttonholesReceived: number;
      accessorySent: number;
      accessoryReady: number;
      accessoryNeedsFix: number;
      lines: Map<string, ActivityLineAcc>;
    };

    type WorkshopAcc = {
      workshopId: string;
      name: string;
      phone: string | null;
      sewingSent: number;
      sewingReceived: number;
      buttonholesSent: number;
      buttonholesReceived: number;
      accessorySent: number;
      accessoryReady: number;
      accessoryNeedsFix: number;
      batchesCount: number;
      receiptsCount: number;
      byOrder: Map<string, WorkshopModelAcc>;
    };

    const wsMap = new Map<string, WorkshopAcc>();

    const getWs = (w: {
      id: string;
      name: string;
      phone: string | null;
    }): WorkshopAcc => {
      let cur = wsMap.get(w.id);
      if (!cur) {
        cur = {
          workshopId: w.id,
          name: w.name,
          phone: w.phone,
          sewingSent: 0,
          sewingReceived: 0,
          buttonholesSent: 0,
          buttonholesReceived: 0,
          accessorySent: 0,
          accessoryReady: 0,
          accessoryNeedsFix: 0,
          batchesCount: 0,
          receiptsCount: 0,
          byOrder: new Map(),
        };
        wsMap.set(w.id, cur);
      }
      return cur;
    };

    const getOrderAcc = (
      ws: WorkshopAcc,
      o: {
        id: string;
        orderNumber: string;
        title: string | null;
        customer: { name: string };
      },
    ): WorkshopModelAcc => {
      let cur = ws.byOrder.get(o.id);
      if (!cur) {
        cur = {
          order: {
            id: o.id,
            orderNumber: o.orderNumber,
            title: o.title,
            customerName: o.customer.name,
          },
          sewingSent: 0,
          sewingReceived: 0,
          buttonholesSent: 0,
          buttonholesReceived: 0,
          accessorySent: 0,
          accessoryReady: 0,
          accessoryNeedsFix: 0,
          lines: new Map(),
        };
        ws.byOrder.set(o.id, cur);
      }
      return cur;
    };

    const getLineAcc = (
      ord: WorkshopModelAcc,
      key: string,
      stage: ActivityLineAcc['stage'],
      stageLabel: string,
      itemLabel: string,
      unit: string,
    ): ActivityLineAcc => {
      let cur = ord.lines.get(key);
      if (!cur) {
        cur = {
          key,
          stage,
          stageLabel,
          itemLabel,
          unit,
          sentQty: 0,
          receivedQty: 0,
          needsFixQty: 0,
        };
        ord.lines.set(key, cur);
      }
      return cur;
    };

    for (const b of workshopBatches) {
      const ws = getWs(b.workshop);
      const ord = getOrderAcc(ws, b.order);
      ws.batchesCount += 1;

      const isBtn = b.section === WorkshopSection.BUTTONHOLES;
      if (isBtn) {
        ws.buttonholesSent += b.sentQty;
        ord.buttonholesSent += b.sentQty;
      } else {
        ws.sewingSent += b.sentQty;
        ord.sewingSent += b.sentQty;
      }

      const stage = isBtn ? 'BUTTONHOLES' : 'SEWING';
      const stageLabel = isBtn ? 'عراوي' : 'خياطة وتجميع';
      const itemLabel = `${b.orderLine.color} - مقاس ${b.orderLine.size}`;
      const line = getLineAcc(
        ord,
        `${stage}:${b.orderLine.color}:${b.orderLine.size}`,
        stage,
        stageLabel,
        itemLabel,
        'قطعة',
      );
      line.sentQty += b.sentQty;
    }

    for (const r of workshopReceipts) {
      const ws = getWs(r.batch.workshop);
      const ord = getOrderAcc(ws, r.batch.order);
      ws.receiptsCount += 1;

      const isBtn = r.batch.section === WorkshopSection.BUTTONHOLES;
      if (isBtn) {
        ws.buttonholesReceived += r.quantity;
        ord.buttonholesReceived += r.quantity;
      } else {
        ws.sewingReceived += r.quantity;
        ord.sewingReceived += r.quantity;
      }

      const stage = isBtn ? 'BUTTONHOLES' : 'SEWING';
      const stageLabel = isBtn ? 'عراوي' : 'خياطة وتجميع';
      const itemLabel = `${r.batch.orderLine.color} - مقاس ${r.batch.orderLine.size}`;
      const line = getLineAcc(
        ord,
        `${stage}:${r.batch.orderLine.color}:${r.batch.orderLine.size}`,
        stage,
        stageLabel,
        itemLabel,
        'قطعة',
      );
      line.receivedQty += r.quantity;
    }

    for (const b of accBatches) {
      const ws = getWs(b.workshop);
      const ord = getOrderAcc(ws, b.order);
      const qty = Number(b.sentQty || 0);
      ws.batchesCount += 1;
      ws.accessorySent = round3(ws.accessorySent + qty);
      ord.accessorySent = round3(ord.accessorySent + qty);

      const matName =
        b.orderMaterial.material?.name ??
        b.orderMaterial.customName ??
        'إكسسوار';
      const unit = b.orderMaterial.material?.unit ?? b.orderMaterial.unit;
      const itemLabel = `${matName} (${b.accessoryColor}${b.clothColor ? ` / ${b.clothColor}` : ''}) · ${b.processName}`;
      const line = getLineAcc(
        ord,
        `ACC:${matName}:${b.accessoryColor}:${b.clothColor}:${b.processName}`,
        'ACCESSORY_PREP',
        'تجهيز إكسسوارات',
        itemLabel,
        unit,
      );
      line.sentQty = round3(line.sentQty + qty);
    }

    for (const r of accReceipts) {
      const ws = getWs(r.batch.workshop);
      const ord = getOrderAcc(ws, r.batch.order);
      const ready = Number(r.readyQty || 0);
      const fix = Number(r.needsFixQty || 0);
      ws.receiptsCount += 1;
      ws.accessoryReady = round3(ws.accessoryReady + ready);
      ws.accessoryNeedsFix = round3(ws.accessoryNeedsFix + fix);
      ord.accessoryReady = round3(ord.accessoryReady + ready);
      ord.accessoryNeedsFix = round3(ord.accessoryNeedsFix + fix);

      const matName =
        r.batch.orderMaterial.material?.name ??
        r.batch.orderMaterial.customName ??
        'إكسسوار';
      const unit =
        r.batch.orderMaterial.material?.unit ?? r.batch.orderMaterial.unit;
      const itemLabel = `${matName} (${r.batch.accessoryColor}${r.batch.clothColor ? ` / ${r.batch.clothColor}` : ''}) · ${r.batch.processName}`;
      const line = getLineAcc(
        ord,
        `ACC:${matName}:${r.batch.accessoryColor}:${r.batch.clothColor}:${r.batch.processName}`,
        'ACCESSORY_PREP',
        'تجهيز إكسسوارات',
        itemLabel,
        unit,
      );
      line.receivedQty = round3(line.receivedQty + ready);
      line.needsFixQty = round3(line.needsFixQty + fix);
    }

    const workshops = [...wsMap.values()]
      .filter((w) => {
        if (!searchLower) return true;
        return (
          w.name.toLowerCase().includes(searchLower) ||
          [...w.byOrder.values()].some(
            (m) =>
              m.order.orderNumber.toLowerCase().includes(searchLower) ||
              (m.order.title ?? '').toLowerCase().includes(searchLower),
          )
        );
      })
      .map((w) => {
        const totalGarmentSent = w.sewingSent + w.buttonholesSent;
        const totalGarmentReceived = w.sewingReceived + w.buttonholesReceived;

        return {
          workshopId: w.workshopId,
          name: w.name,
          phone: w.phone,
          sewingSent: w.sewingSent,
          sewingReceived: w.sewingReceived,
          buttonholesSent: w.buttonholesSent,
          buttonholesReceived: w.buttonholesReceived,
          accessorySent: w.accessorySent,
          accessoryReady: w.accessoryReady,
          accessoryNeedsFix: w.accessoryNeedsFix,
          totalGarmentSent,
          totalGarmentReceived,
          batchesCount: w.batchesCount,
          receiptsCount: w.receiptsCount,
          modelsCount: w.byOrder.size,
          models: [...w.byOrder.values()]
            .map((m) => ({
              orderId: m.order.id,
              orderNumber: m.order.orderNumber,
              title: m.order.title,
              customerName: m.order.customerName,
              sewingSent: m.sewingSent,
              sewingReceived: m.sewingReceived,
              buttonholesSent: m.buttonholesSent,
              buttonholesReceived: m.buttonholesReceived,
              accessorySent: m.accessorySent,
              accessoryReady: m.accessoryReady,
              accessoryNeedsFix: m.accessoryNeedsFix,
              lines: [...m.lines.values()],
            }))
            .sort(
              (a, b) =>
                b.sewingReceived +
                b.buttonholesReceived +
                b.accessoryReady -
                (a.sewingReceived + a.buttonholesReceived + a.accessoryReady),
            ),
        };
      })
      .sort(
        (a, b) =>
          b.totalGarmentReceived +
            b.accessoryReady -
            (a.totalGarmentReceived + a.accessoryReady) ||
          a.name.localeCompare(b.name, 'ar'),
      );

    return {
      range: { from: range.from, to: range.to },
      selectedSteps,
      totals: {
        workshopsCount: workshops.length,
        totalGarmentSent: workshops.reduce((s, w) => s + w.totalGarmentSent, 0),
        totalGarmentReceived: workshops.reduce(
          (s, w) => s + w.totalGarmentReceived,
          0,
        ),
        totalAccessoryReady: round3(
          workshops.reduce((s, w) => s + w.accessoryReady, 0),
        ),
      },
      workshops,
    };
  }
}
