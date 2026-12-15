import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  HoldStatus,
  OrderStepStatus,
  OrderStepType,
  SampleStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { UpdateStepDto } from './dto/update-step.dto';
import { ALL_ORDER_STEPS, findUnmetDependencies } from './order-step-rules';
import { ReorderStepsDto } from './dto/reorder-steps.dto';
import { computeOrderTracking } from './order-tracking.helper';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Generates a new order code in the format `<letter>-<4 digits>`,
   * e.g. `e-2314`. Retries are handled by the caller.
   */
  private generateOrderCode(): string {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const letter = letters[Math.floor(Math.random() * letters.length)];
    const digits = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    return `${letter}-${digits}`;
  }

  async create(dto: CreateOrderDto, userId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: dto.customerId, deletedAt: null },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    if (dto.sourceOrderId) {
      const sourceOrder = await this.prisma.order.findFirst({
        where: { id: dto.sourceOrderId, deletedAt: null },
        select: { id: true },
      });
      if (!sourceOrder) {
        throw new NotFoundException('Source order not found');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      let orderNumber = this.generateOrderCode();
      for (let attempt = 0; attempt < 10; attempt++) {
        const conflict = await tx.order.findUnique({
          where: { orderNumber },
          select: { id: true },
        });
        if (!conflict) break;
        orderNumber = this.generateOrderCode();
      }

      const created = await tx.order.create({
        data: {
          orderNumber,
          customerId: dto.customerId,
          sourceOrderId: dto.sourceOrderId ?? null,
          repeatNote: dto.repeatNote?.trim() || null,
          title: dto.title?.trim(),
          season: dto.season?.trim() || null,
          note: dto.note?.trim(),
          createdById: userId,
          steps: {
            create: ALL_ORDER_STEPS.map((type, index) => ({
              type,
              sortOrder: index + 1,
            })),
          },
          ...(dto.attachmentIds?.length
            ? {
                attachments: {
                  create: dto.attachmentIds.map((attachmentId) => ({
                    attachmentId,
                  })),
                },
              }
            : {}),
        },
        include: {
          customer: true,
          sourceOrder: {
            select: { id: true, orderNumber: true, title: true },
          },
          steps: { orderBy: { sortOrder: 'asc' } },
          attachments: { include: { attachment: true } },
        },
      });

      const repeatCounts = new Map<string, number>();
      if (created.sourceOrderId) {
        const count = await tx.order.count({
          where: { sourceOrderId: created.sourceOrderId, deletedAt: null },
        });
        repeatCounts.set(created.sourceOrderId, count);
      }

      return this.attachRepeatMeta(created, repeatCounts);
    });
  }

  async update(id: string, dto: UpdateOrderDto) {
    const existing = await this.prisma.order.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Order not found');

    return this.prisma.order.update({
      where: { id },
      data: {
        ...(dto.title !== undefined
          ? { title: dto.title?.trim() || null }
          : {}),
        ...(dto.season !== undefined
          ? { season: dto.season?.trim() || null }
          : {}),
        ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}),
        version: { increment: 1 },
      },
      include: {
        customer: true,
        sourceOrder: {
          select: { id: true, orderNumber: true, title: true },
        },
        steps: { orderBy: { sortOrder: 'asc' } },
      },
    });
  }

  async findAll(filters?: { customerId?: string; search?: string }) {
    const orders = await this.prisma.order.findMany({
      where: {
        deletedAt: null,
        ...(filters?.customerId ? { customerId: filters.customerId } : {}),
        ...(filters?.search
          ? {
              OR: [
                {
                  orderNumber: {
                    contains: filters.search,
                    mode: 'insensitive',
                  },
                },
                { title: { contains: filters.search, mode: 'insensitive' } },
                { season: { contains: filters.search, mode: 'insensitive' } },
                {
                  customer: {
                    name: { contains: filters.search, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        sourceOrder: {
          select: { id: true, orderNumber: true, title: true },
        },
        steps: { orderBy: { sortOrder: 'asc' } },
        attachments: {
          include: { attachment: { select: { id: true, key: true } } },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Compute how many repeats have been made for each source order
    const sourceIds = [
      ...new Set(
        orders
          .map((o) => o.sourceOrder?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const repeatCounts = new Map<string, number>();
    if (sourceIds.length > 0) {
      const children = await this.prisma.order.findMany({
        where: { sourceOrderId: { in: sourceIds }, deletedAt: null },
        select: { id: true, sourceOrderId: true },
        orderBy: { createdAt: 'asc' },
      });
      for (const ch of children) {
        if (!ch.sourceOrderId) continue;
        repeatCounts.set(
          ch.sourceOrderId,
          (repeatCounts.get(ch.sourceOrderId) ?? 0) + 1,
        );
      }
    }

    return orders.map((o) => {
      const firstKey = o.attachments[0]?.attachment?.key;
      const withImage = {
        ...o,
        imageUrl: firstKey ? `/uploads/${firstKey}` : null,
      };
      return this.attachRepeatMeta(withImage, repeatCounts);
    });
  }

  async findOne(id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, deletedAt: null },
      include: {
        customer: true,
        sourceOrder: {
          select: { id: true, orderNumber: true, title: true },
        },
        steps: {
          orderBy: { sortOrder: 'asc' },
          include: { attachments: { include: { attachment: true } } },
        },
        attachments: { include: { attachment: true } },
        patterns: {
          where: { deletedAt: null },
          orderBy: { versionNum: 'desc' },
          include: {
            attachments: {
              where: { attachment: { deletedAt: null } },
              include: { attachment: true },
            },
          },
        },
        samples: {
          where: { deletedAt: null },
          orderBy: { attemptNum: 'desc' },
          include: { attachments: { include: { attachment: true } } },
        },
        lines: {
          include: {
            cuttingRecords: { select: { quantity: true } },
            ironingRecords: { select: { quantity: true } },
            accessoryFittingRecords: { select: { quantity: true } },
            qualityChecks: { select: { passedQty: true, rejectedQty: true } },
          },
        },
        holds: {
          where: { status: 'OPEN' },
          include: { orderLine: { select: { color: true, size: true } } },
        },
        workshopBatches: {
          include: {
            workshop: { select: { name: true } },
            orderLine: { select: { color: true, size: true } },
            receipts: { select: { quantity: true } },
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const repeatCounts = new Map<string, number>();
    if (order.sourceOrderId) {
      const count = await this.prisma.order.count({
        where: { sourceOrderId: order.sourceOrderId, deletedAt: null },
      });
      repeatCounts.set(order.sourceOrderId, count);
    }

    return {
      ...this.attachRepeatMeta(order, repeatCounts),
      tracking: computeOrderTracking(order),
    };
  }

  async updateStep(
    orderId: string,
    stepType: OrderStepType,
    dto: UpdateStepDto,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { steps: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const unmet = findUnmetDependencies(stepType, dto.status, order.steps);
    if (unmet.length > 0) {
      throw new BadRequestException(
        `Cannot move ${stepType} to ${dto.status}; unmet prerequisites: ${unmet.join(', ')}`,
      );
    }

    const existing = order.steps.find((s) => s.type === stepType);
    if (!existing) throw new NotFoundException('Step not found');

    const now = new Date();
    return this.prisma.orderStep.update({
      where: { id: existing.id },
      data: {
        status: dto.status,
        ...(dto.note !== undefined ? { note: dto.note.trim() } : {}),
        startedAt:
          dto.status === OrderStepStatus.IN_PROGRESS && !existing.startedAt
            ? now
            : existing.startedAt,
        doneAt: dto.status === OrderStepStatus.DONE ? now : null,
        version: { increment: 1 },
      },
    });
  }

  async reorderSteps(orderId: string, dto: ReorderStepsDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      select: { id: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    await this.prisma.$transaction(
      dto.order.map((type, index) =>
        this.prisma.orderStep.update({
          where: { orderId_type: { orderId, type } },
          data: {
            sortOrder: index + 1,
            version: { increment: 1 },
          },
        }),
      ),
    );

    return this.prisma.orderStep.findMany({
      where: { orderId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async updateStepNote(orderId: string, stepType: OrderStepType, note: string) {
    const step = await this.prisma.orderStep.findUnique({
      where: { orderId_type: { orderId, type: stepType } },
    });
    if (!step) throw new NotFoundException('Step not found');
    return this.prisma.orderStep.update({
      where: { id: step.id },
      data: { note: note.trim(), version: { increment: 1 } },
    });
  }

  async getTodayBoard() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const isToday = (d?: Date | null) => Boolean(d && d >= startOfToday);

    const orders = await this.prisma.order.findMany({
      where: {
        deletedAt: null,
        OR: [
          {
            steps: {
              some: {
                status: {
                  in: [
                    OrderStepStatus.NOT_STARTED,
                    OrderStepStatus.IN_PROGRESS,
                    OrderStepStatus.BLOCKED,
                  ],
                },
              },
            },
          },
          { steps: { some: { doneAt: { gte: startOfToday } } } },
          { deliveries: { some: { createdAt: { gte: startOfToday } } } },
        ],
      },
      include: {
        customer: { select: { name: true } },
        steps: {
          orderBy: { sortOrder: 'asc' },
          include: {
            attachments: {
              where: { attachment: { deletedAt: null } },
              include: { attachment: true },
            },
          },
        },
        patterns: {
          where: { deletedAt: null },
          orderBy: { versionNum: 'desc' },
          take: 1,
          select: { versionNum: true, note: true },
        },
        samples: {
          where: { deletedAt: null },
          orderBy: { attemptNum: 'desc' },
          take: 1,
          select: { attemptNum: true, status: true, note: true },
        },
        holds: {
          where: { status: HoldStatus.OPEN },
          select: { stage: true, quantity: true, reason: true },
        },
        lines: {
          include: {
            cuttingRecords: { select: { quantity: true, createdAt: true } },
            workshopBatches: {
              select: {
                sentQty: true,
                createdAt: true,
                workshop: { select: { name: true } },
                receipts: { select: { quantity: true, createdAt: true } },
              },
            },
            ironingRecords: { select: { quantity: true, createdAt: true } },
            accessoryFittingRecords: {
              select: { quantity: true, createdAt: true },
            },
            qualityChecks: {
              select: { passedQty: true, rejectedQty: true, createdAt: true },
            },
            deliveryItems: {
              select: {
                quantity: true,
                delivery: { select: { createdAt: true } },
              },
            },
          },
        },
        attachments: {
          where: { attachment: { deletedAt: null } },
          include: { attachment: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const STATIONS: Array<{
      key: OrderStepType;
      name: string;
      kind: 'task' | 'qty';
      verb?: string;
    }> = [
      { key: OrderStepType.PATTERN, name: 'الباترون', kind: 'task' },
      { key: OrderStepType.SAMPLE, name: 'العينة', kind: 'task' },
      { key: OrderStepType.ACCESSORIES, name: 'الإكسسوارات', kind: 'task' },
      { key: OrderStepType.CLOTH, name: 'القماش', kind: 'task' },
      { key: OrderStepType.CUTTING, name: 'القص', kind: 'qty', verb: 'للقص' },
      {
        key: OrderStepType.WORKSHOP,
        name: 'المشغل',
        kind: 'qty',
        verb: 'للاستلام',
      },
      { key: OrderStepType.IRONING, name: 'الكوي', kind: 'qty', verb: 'للكوي' },
      {
        key: OrderStepType.ACCESSORY_FITTING,
        name: 'تركيب الإكسسوارات',
        kind: 'qty',
        verb: 'للتركيب',
      },
      {
        key: OrderStepType.FINAL_CHECK,
        name: 'الفحص النهائي',
        kind: 'qty',
        verb: 'للفحص',
      },
      {
        key: OrderStepType.DELIVERY,
        name: 'التسليم',
        kind: 'qty',
        verb: 'للتسليم',
      },
    ];

    const buckets = new Map<OrderStepType, any[]>();
    for (const st of STATIONS) buckets.set(st.key, []);

    for (const order of orders) {
      const title = order.title?.trim() || order.customer.name;
      const stepMap = new Map(order.steps.map((s) => [s.type, s]));

      const holdLabel = (stage: OrderStepType) => {
        const list = order.holds.filter((h) => h.stage === stage);
        if (list.length === 0) return null;
        const totalHold = list.reduce((s, h) => s + h.quantity, 0);
        return `${list[0].reason} (${totalHold} قطع)`;
      };

      // Aggregate quantities across all order lines
      let orderedTotal = 0;
      let cutTotal = 0;
      let workshopSentTotal = 0;
      let workshopReceivedTotal = 0;
      let ironedTotal = 0;
      let fittedTotal = 0;
      let qcPassedTotal = 0;
      let deliveredTotal = 0;

      let cutToday = false;
      let workshopToday = false;
      let ironToday = false;
      let fitToday = false;
      let qcToday = false;
      let deliverToday = false;

      const workshopNames = new Set<string>();

      for (const line of order.lines) {
        orderedTotal += line.orderedQty;

        for (const r of line.cuttingRecords) {
          cutTotal += r.quantity;
          if (isToday(r.createdAt)) cutToday = true;
        }
        for (const b of line.workshopBatches) {
          workshopSentTotal += b.sentQty;
          workshopNames.add(b.workshop.name);
          if (isToday(b.createdAt)) workshopToday = true;
          for (const rec of b.receipts) {
            workshopReceivedTotal += rec.quantity;
            if (isToday(rec.createdAt)) workshopToday = true;
          }
        }
        for (const r of line.ironingRecords) {
          ironedTotal += r.quantity;
          if (isToday(r.createdAt)) ironToday = true;
        }
        for (const r of line.accessoryFittingRecords) {
          fittedTotal += r.quantity;
          if (isToday(r.createdAt)) fitToday = true;
        }
        for (const q of line.qualityChecks) {
          qcPassedTotal += q.passedQty;
          if (isToday(q.createdAt)) qcToday = true;
        }
        for (const d of line.deliveryItems) {
          deliveredTotal += d.quantity;
          if (isToday(d.delivery.createdAt)) deliverToday = true;
        }
      }

      const who = [...workshopNames].join('، ') || null;

      // ── Task stations (PATTERN, SAMPLE, ACCESSORIES, CLOTH) ──
      const taskSteps: OrderStepType[] = [
        OrderStepType.PATTERN,
        OrderStepType.SAMPLE,
        OrderStepType.ACCESSORIES,
        OrderStepType.CLOTH,
      ];

      // Find first unstarted task step so new orders surface in their current station
      const firstOpenTask = taskSteps.find((t) => {
        const st = stepMap.get(t);
        return (
          st &&
          st.status !== OrderStepStatus.DONE &&
          st.status !== OrderStepStatus.SKIPPED
        );
      });

      for (const type of taskSteps) {
        const step = stepMap.get(type);
        if (!step || step.status === OrderStepStatus.SKIPPED) continue;

        const completedToday =
          step.status === OrderStepStatus.DONE && isToday(step.doneAt);
        const isActive =
          step.status === OrderStepStatus.IN_PROGRESS ||
          step.status === OrderStepStatus.BLOCKED;
        const isNextTodo =
          step.status === OrderStepStatus.NOT_STARTED && type === firstOpenTask;

        if (!completedToday && !isActive && !isNextTodo) continue;

        let note = step.note?.trim() || null;
        if (!note) {
          if (type === OrderStepType.PATTERN) {
            const latest = order.patterns[0];
            note = latest
              ? `إصدار باترون v${latest.versionNum}`
              : 'إصدار الباترون';
          } else if (type === OrderStepType.SAMPLE) {
            const latest = order.samples[0];
            note =
              latest?.status === SampleStatus.PENDING
                ? 'بانتظار موافقة الزبون'
                : 'تجهيز واعتماد العينة';
          } else if (type === OrderStepType.ACCESSORIES) {
            note = 'تجهيز الإكسسوارات';
          } else if (type === OrderStepType.CLOTH) {
            note = 'تحديد الألوان والمقاسات';
          }
        }

        buckets.get(type)!.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          title,
          note,
          status:
            step.status === OrderStepStatus.DONE
              ? 'done'
              : step.status === OrderStepStatus.IN_PROGRESS
                ? 'doing'
                : 'todo',
          hold:
            holdLabel(type) ??
            (step.status === OrderStepStatus.BLOCKED ? 'المرحلة متوقفة' : null),
        });
      }

      // ── Quantity stations (CUTTING -> DELIVERY) ──────────────
      if (orderedTotal === 0) continue;

      const pushQtyRow = (
        type: OrderStepType,
        done: number,
        total: number,
        hasWorkAvailable: boolean,
        touchedToday: boolean,
        extra?: { who?: string | null },
      ) => {
        const step = stepMap.get(type);
        if (!step || step.status === OrderStepStatus.SKIPPED || total <= 0) {
          return;
        }

        const clampedDone = Math.max(0, Math.min(done, total));
        const isComplete =
          clampedDone >= total || step.status === OrderStepStatus.DONE;

        if (isComplete) {
          // Only show finished rows if they were completed today
          if (!isToday(step.doneAt) && !touchedToday) return;
          buckets.get(type)!.push({
            orderId: order.id,
            orderNumber: order.orderNumber,
            title,
            total,
            done: total,
            who: extra?.who ?? null,
          });
          return;
        }

        const isActive =
          step.status === OrderStepStatus.IN_PROGRESS ||
          step.status === OrderStepStatus.BLOCKED ||
          clampedDone > 0 ||
          hasWorkAvailable;

        if (!isActive) return;

        buckets.get(type)!.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          title,
          total,
          done: clampedDone,
          hold:
            holdLabel(type) ??
            (step.status === OrderStepStatus.BLOCKED ? 'المرحلة متوقفة' : null),
          who: extra?.who ?? null,
        });
      };

      const clothDone =
        stepMap.get(OrderStepType.CLOTH)?.status === OrderStepStatus.DONE;
      const ironingSkipped =
        stepMap.get(OrderStepType.IRONING)?.status === OrderStepStatus.SKIPPED;
      const fittingSkipped =
        stepMap.get(OrderStepType.ACCESSORY_FITTING)?.status ===
        OrderStepStatus.SKIPPED;

      const finishingReady =
        !ironingSkipped && !fittingSkipped
          ? Math.min(ironedTotal, fittedTotal)
          : !ironingSkipped
            ? ironedTotal
            : !fittingSkipped
              ? fittedTotal
              : workshopReceivedTotal;

      pushQtyRow(
        OrderStepType.CUTTING,
        cutTotal,
        orderedTotal,
        clothDone,
        cutToday,
      );
      pushQtyRow(
        OrderStepType.WORKSHOP,
        workshopReceivedTotal,
        Math.max(orderedTotal, workshopSentTotal),
        cutTotal > 0 || workshopSentTotal > 0,
        workshopToday,
        { who },
      );
      pushQtyRow(
        OrderStepType.IRONING,
        ironedTotal,
        orderedTotal,
        workshopReceivedTotal > 0,
        ironToday,
      );
      pushQtyRow(
        OrderStepType.ACCESSORY_FITTING,
        fittedTotal,
        orderedTotal,
        workshopReceivedTotal > 0,
        fitToday,
      );
      pushQtyRow(
        OrderStepType.FINAL_CHECK,
        qcPassedTotal,
        orderedTotal,
        finishingReady > 0,
        qcToday,
      );
      pushQtyRow(
        OrderStepType.DELIVERY,
        deliveredTotal,
        orderedTotal,
        qcPassedTotal > 0,
        deliverToday,
      );
    }

    return STATIONS.map((st) => ({
      key: st.key,
      name: st.name,
      kind: st.kind,
      verb: st.verb,
      rows: buckets.get(st.key) ?? [],
    }));
  }

  private attachRepeatMeta<
    T extends {
      sourceOrder?: {
        id: string;
        orderNumber: string;
        title?: string | null;
      } | null;
    },
  >(order: T, repeatCountsBySourceId: Map<string, number>) {
    const src = order.sourceOrder;
    if (!src) {
      return {
        ...order,
        repeatCount: null as number | null,
        repeatLabel: null as string | null,
      };
    }
    const repeatCount = repeatCountsBySourceId.get(src.id) ?? 1;
    return {
      ...order,
      repeatCount,
      repeatLabel: `موديل مكرر للمرة ${repeatCount} عن الموديل رقم ${src.orderNumber}`,
    };
  }
}
