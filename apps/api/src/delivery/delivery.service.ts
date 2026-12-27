import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  OrderStepStatus,
  OrderStepType,
  ReturnDisposition,
  WorkshopTransferTarget,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { findUnmetDependencies } from '../orders/order-step-rules';
import { RecordStageDto } from './dto/record-stage.dto';
import { RecordQualityCheckDto } from './dto/record-qc.dto';
import { CreateDeliveryDto } from './dto/create-delivery.dto';
import { CreateReturnDto } from './dto/create-return.dto';
import {
  ensurePreviousStepsFilled,
  syncStepCompletion,
} from '../orders/order-step-auto-complete';

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Records pieces through كوي (IRONING) or تركيب إكسسوارات (ACCESSORY_FITTING). */
  async recordStage(
    orderId: string,
    stage: 'IRONING' | 'PACKAGING' | 'ACCESSORY_FITTING',
    dto: RecordStageDto,
    userId: string,
  ) {
    const stageLabel =
      stage === 'IRONING'
        ? 'الكوي'
        : stage === 'PACKAGING'
          ? 'الامبلاج'
          : 'تركيب الإكسسوارات';

    const stepType: OrderStepType =
      stage === 'PACKAGING' ? OrderStepType.IRONING : stage;

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { steps: true },
    });
    if (!order) throw new NotFoundException('الطلب غير موجود');

    const step = order.steps.find((s) => s.type === stepType);
    if (step?.status === OrderStepStatus.SKIPPED) {
      throw new BadRequestException(
        `لا يمكن التسجيل في مرحلة ${stageLabel} لأنها محددة كمرحلة متخطاة لهذا الطلب`,
      );
    }

    const unmet = findUnmetDependencies(
      stepType,
      OrderStepStatus.IN_PROGRESS,
      order.steps,
    );
    if (unmet.length > 0) {
      throw new BadRequestException(
        `لا يمكن التسجيل في مرحلة ${stageLabel} قبل إكمال المراحل السابقة المطلوبة`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const line = await tx.orderLine.findFirst({
        where: { id: dto.orderLineId, orderId },
      });
      if (!line) throw new NotFoundException('بند الطلب غير موجود');

      const doneQty = await this.getStageQty(tx, stage, dto.orderLineId);
      if (dto.autoCompletePrevious) {
        await ensurePreviousStepsFilled(tx, {
          orderId,
          orderLineId: dto.orderLineId,
          targetStep:
            stage === 'ACCESSORY_FITTING' ? 'ACCESSORY_FITTING' : 'IRONING',
          requiredTotal: doneQty + dto.quantity,
          userId,
          steps: order.steps,
        });
      }
      const sourceQty = await this.getWorkshopOutputQty(tx, dto.orderLineId);
      const available = Math.max(0, sourceQty - doneQty);

      if (dto.quantity > available) {
        if (sourceQty === 0) {
          throw new BadRequestException(
            'لا توجد قطع مستلمة من الخياطة أو الإصلاح بعد. يرجى استلام القطع من المشغل أولاً.',
          );
        }
        if (available === 0) {
          throw new BadRequestException(
            `تم إنجاز جميع القطع المستلمة من الخياطة بالكامل (المتاح حالياً: 0 قطعة).`,
          );
        }
        throw new BadRequestException(
          `لا يمكن تسجيل ${dto.quantity} قطعة. المتاح حالياً من الخياطة/الإصلاح هو ${available} قطعة فقط.`,
        );
      }

      const data = {
        orderLineId: dto.orderLineId,
        quantity: dto.quantity,
        note: dto.note?.trim(),
        createdById: userId,
      };
      const record =
        stage === 'IRONING'
          ? await tx.ironingRecord.create({ data })
          : stage === 'PACKAGING'
            ? await tx.packagingRecord.create({ data })
            : await tx.accessoryFittingRecord.create({ data });

      if (step && step.status === OrderStepStatus.NOT_STARTED) {
        await tx.orderStep.updateMany({
          where: { id: step.id, status: OrderStepStatus.NOT_STARTED },
          data: {
            status: OrderStepStatus.IN_PROGRESS,
            startedAt: new Date(),
            version: { increment: 1 },
          },
        });
      }

      await syncStepCompletion(
        tx,
        orderId,
        stage === 'ACCESSORY_FITTING' ? 'ACCESSORY_FITTING' : 'IRONING',
      );

      return record;
    });
  }

  /** Pieces received from workshops, plus pieces sent back for repair. */
  private async getWorkshopOutputQty(
    tx: Prisma.TransactionClient | PrismaService,
    orderLineId: string,
  ): Promise<number> {
    const [releasedAgg, repairAgg] = await Promise.all([
      tx.workshopTransfer.aggregate({
        where: {
          orderLineId,
          toTarget: WorkshopTransferTarget.NEXT_STEP,
        },
        _sum: { quantity: true },
      }),
      tx.returnItem.aggregate({
        where: { orderLineId, disposition: ReturnDisposition.REPAIR },
        _sum: { quantity: true },
      }),
    ]);
    return (releasedAgg._sum.quantity ?? 0) + (repairAgg._sum.quantity ?? 0);
  }

  private async getStageQty(
    tx: Prisma.TransactionClient | PrismaService,
    stage: 'IRONING' | 'PACKAGING' | 'ACCESSORY_FITTING',
    orderLineId: string,
  ): Promise<number> {
    const agg =
      stage === 'IRONING'
        ? await tx.ironingRecord.aggregate({
            where: { orderLineId },
            _sum: { quantity: true },
          })
        : stage === 'PACKAGING'
          ? await tx.packagingRecord.aggregate({
              where: { orderLineId },
              _sum: { quantity: true },
            })
          : await tx.accessoryFittingRecord.aggregate({
              where: { orderLineId },
              _sum: { quantity: true },
            });
    return agg._sum.quantity ?? 0;
  }

  private async getReadyForQcQty(
    tx: Prisma.TransactionClient | PrismaService,
    orderLineId: string,
    steps: Array<{ type: OrderStepType; status: OrderStepStatus }>,
  ): Promise<number> {
    const applies = (t: OrderStepType) =>
      steps.find((s) => s.type === t)?.status !== OrderStepStatus.SKIPPED;

    const quantities: number[] = [];
    if (applies(OrderStepType.IRONING)) {
      const [ironed, packaged] = await Promise.all([
        this.getStageQty(tx, 'IRONING', orderLineId),
        this.getStageQty(tx, 'PACKAGING', orderLineId),
      ]);
      // Independent priority: either كوي or امبلاج unlocks QC (use Math.min if both are required)
      quantities.push(Math.max(ironed, packaged));
    }
    if (applies(OrderStepType.ACCESSORY_FITTING)) {
      quantities.push(
        await this.getStageQty(
          tx,
          OrderStepType.ACCESSORY_FITTING,
          orderLineId,
        ),
      );
    }
    return quantities.length > 0
      ? Math.min(...quantities)
      : this.getWorkshopOutputQty(tx, orderLineId);
  }

  async recordQualityCheck(
    orderId: string,
    dto: RecordQualityCheckDto,
    userId: string,
  ) {
    const rejectedQty = dto.rejectedQty ?? 0;
    const totalChecked = dto.passedQty + rejectedQty;
    if (totalChecked <= 0) {
      throw new BadRequestException(
        'passedQty + rejectedQty must be greater than zero',
      );
    }

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { steps: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const unmet = findUnmetDependencies(
      OrderStepType.FINAL_CHECK,
      OrderStepStatus.IN_PROGRESS,
      order.steps,
    );
    if (unmet.length > 0) {
      throw new BadRequestException(
        `Cannot record final check; unmet prerequisites: ${unmet.join(', ')}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const line = await tx.orderLine.findFirst({
        where: { id: dto.orderLineId, orderId },
      });
      if (!line) throw new NotFoundException('Order line not found on order');

      const qcAgg = await tx.qualityCheck.aggregate({
        where: { orderLineId: dto.orderLineId },
        _sum: { passedQty: true, rejectedQty: true },
      });
      const alreadyChecked =
        (qcAgg._sum.passedQty ?? 0) + (qcAgg._sum.rejectedQty ?? 0);
      if (dto.autoCompletePrevious) {
        await ensurePreviousStepsFilled(tx, {
          orderId,
          orderLineId: dto.orderLineId,
          targetStep: 'FINAL_CHECK',
          requiredTotal: alreadyChecked + totalChecked,
          userId,
          steps: order.steps,
        });
      }
      const readyQty = await this.getReadyForQcQty(
        tx,
        dto.orderLineId,
        order.steps,
      );
      const available = readyQty - alreadyChecked;

      if (totalChecked > available) {
        throw new BadRequestException(
          available === 0
            ? 'لا توجد قطع جاهزة للفحص النهائي حالياً. يرجى تسجيل القطع في مرحلتي الكوي وتركيب الإكسسوارات أولاً (أو تخطي المرحلة غير المطلوبة).'
            : `لا يمكن فحص ${totalChecked} قطعة. المتاح حالياً للفحص النهائي هو ${available} قطعة فقط.`,
        );
      }

      const qc = await tx.qualityCheck.create({
        data: {
          orderLineId: dto.orderLineId,
          passedQty: dto.passedQty,
          rejectedQty,
          note: dto.note?.trim(),
          createdById: userId,
        },
      });

      const step = order.steps.find(
        (s) => s.type === OrderStepType.FINAL_CHECK,
      );
      if (step && step.status === OrderStepStatus.NOT_STARTED) {
        await tx.orderStep.updateMany({
          where: { id: step.id, status: OrderStepStatus.NOT_STARTED },
          data: {
            status: OrderStepStatus.IN_PROGRESS,
            startedAt: new Date(),
            version: { increment: 1 },
          },
        });
      }

      await syncStepCompletion(tx, orderId, 'FINAL_CHECK');

      return qc;
    });
  }

  async createDelivery(
    orderId: string,
    dto: CreateDeliveryDto,
    userId: string,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { steps: true, lines: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const unmet = findUnmetDependencies(
      OrderStepType.DELIVERY,
      OrderStepStatus.IN_PROGRESS,
      order.steps,
    );
    if (unmet.length > 0) {
      throw new BadRequestException(
        `Cannot create delivery; unmet prerequisites: ${unmet.join(', ')}`,
      );
    }

    const lineIds = new Set(order.lines.map((l) => l.id));
    for (const item of dto.items) {
      if (!lineIds.has(item.orderLineId)) {
        throw new BadRequestException(
          `Order line ${item.orderLineId} does not belong to this order`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      for (const item of dto.items) {
        const deliveredAgg = await tx.deliveryItem.aggregate({
          where: { orderLineId: item.orderLineId },
          _sum: { quantity: true },
        });
        const alreadyDelivered = deliveredAgg._sum.quantity ?? 0;

        if (dto.autoCompletePrevious) {
          await ensurePreviousStepsFilled(tx, {
            orderId,
            orderLineId: item.orderLineId,
            targetStep: 'DELIVERY',
            requiredTotal: alreadyDelivered + item.quantity,
            userId,
            steps: order.steps,
          });
        }

        const passedAgg = await tx.qualityCheck.aggregate({
          where: { orderLineId: item.orderLineId },
          _sum: { passedQty: true },
        });

        const available =
          (passedAgg._sum.passedQty ?? 0) - alreadyDelivered;
        if (item.quantity > available) {
          throw new BadRequestException(
            available === 0
              ? 'لا توجد قطع ناجحة من الفحص النهائي جاهزة للتسليم حالياً.'
              : `لا يمكن تسليم ${item.quantity} قطعة. الجاهز للتسليم حالياً هو ${available} قطعة فقط.`,
          );
        }
      }

      const delivery = await tx.delivery.create({
        data: {
          orderId,
          note: dto.note?.trim(),
          createdById: userId,
          items: {
            create: dto.items.map((i) => ({
              orderLineId: i.orderLineId,
              quantity: i.quantity,
            })),
          },
        },
        include: {
          items: {
            include: { orderLine: { select: { color: true, size: true } } },
          },
        },
      });

      const step = order.steps.find((s) => s.type === OrderStepType.DELIVERY);
      if (step && step.status === OrderStepStatus.NOT_STARTED) {
        await tx.orderStep.updateMany({
          where: { id: step.id, status: OrderStepStatus.NOT_STARTED },
          data: {
            status: OrderStepStatus.IN_PROGRESS,
            startedAt: new Date(),
            version: { increment: 1 },
          },
        });
      }

      await syncStepCompletion(tx, orderId, 'DELIVERY');

      return delivery;
    });
  }

  async createReturn(orderId: string, dto: CreateReturnDto, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { lines: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const lineIds = new Set(order.lines.map((l) => l.id));
    for (const item of dto.items) {
      if (!lineIds.has(item.orderLineId)) {
        throw new BadRequestException(
          `Order line ${item.orderLineId} does not belong to this order`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      for (const item of dto.items) {
        const [deliveredAgg, returnedAgg] = await Promise.all([
          tx.deliveryItem.aggregate({
            where: { orderLineId: item.orderLineId },
            _sum: { quantity: true },
          }),
          tx.returnItem.aggregate({
            where: { orderLineId: item.orderLineId },
            _sum: { quantity: true },
          }),
        ]);

        const maxReturnable =
          (deliveredAgg._sum.quantity ?? 0) - (returnedAgg._sum.quantity ?? 0);
        if (item.quantity > maxReturnable) {
          throw new BadRequestException(
            `لا يمكن إرجاع ${item.quantity} قطعة. الحد الأقصى القابل للإرجاع هو ${maxReturnable} قطعة.`,
          );
        }
      }

      return tx.return.create({
        data: {
          orderId,
          reason: dto.reason?.trim(),
          createdById: userId,
          items: {
            create: dto.items.map((i) => ({
              orderLineId: i.orderLineId,
              quantity: i.quantity,
              disposition: i.disposition,
              note: i.note?.trim(),
            })),
          },
        },
        include: {
          items: {
            include: { orderLine: { select: { color: true, size: true } } },
          },
        },
      });
    });
  }

  async getFulfillmentSummary(orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: {
        steps: true,
        lines: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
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
    if (!order) throw new NotFoundException('الطلب غير موجود');

    const lineIds = order.lines.map((l) => l.id);
    if (lineIds.length === 0) {
      return {
        orderId,
        steps: order.steps.map((st) => ({ type: st.type, status: st.status })),
        lines: [],
        deliveries: [],
        returns: [],
      };
    }

    const [
      ironingSums,
      packagingSums,
      fittingSums,
      qcSums,
      deliveredSums,
      returnSums,
      releasedSums,
      repairReturnSums,
    ] = await Promise.all([
      this.prisma.ironingRecord.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { quantity: true },
      }),
      this.prisma.packagingRecord.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { quantity: true },
      }),
      this.prisma.accessoryFittingRecord.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { quantity: true },
      }),
      this.prisma.qualityCheck.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { passedQty: true, rejectedQty: true },
      }),
      this.prisma.deliveryItem.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { quantity: true },
      }),
      this.prisma.returnItem.groupBy({
        by: ['orderLineId'],
        where: { orderLineId: { in: lineIds } },
        _sum: { quantity: true },
      }),
      this.prisma.workshopTransfer.groupBy({
        by: ['orderLineId'],
        where: {
          orderLineId: { in: lineIds },
          toTarget: WorkshopTransferTarget.NEXT_STEP,
        },
        _sum: { quantity: true },
      }),
      this.prisma.returnItem.groupBy({
        by: ['orderLineId'],
        where: {
          orderLineId: { in: lineIds },
          disposition: ReturnDisposition.REPAIR,
        },
        _sum: { quantity: true },
      }),
    ]);

    const ironMap = new Map(
      ironingSums.map((r) => [r.orderLineId, r._sum.quantity ?? 0]),
    );
    const packMap = new Map(
      packagingSums.map((r) => [r.orderLineId, r._sum.quantity ?? 0]),
    );
    const fitMap = new Map(
      fittingSums.map((r) => [r.orderLineId, r._sum.quantity ?? 0]),
    );
    const qcMap = new Map(
      qcSums.map((r) => [
        r.orderLineId,
        { passed: r._sum.passedQty ?? 0, rejected: r._sum.rejectedQty ?? 0 },
      ]),
    );
    const delMap = new Map(
      deliveredSums.map((r) => [r.orderLineId, r._sum.quantity ?? 0]),
    );
    const retMap = new Map(
      returnSums.map((r) => [r.orderLineId, r._sum.quantity ?? 0]),
    );
    const releasedMap = new Map(
      releasedSums.map((r) => [r.orderLineId, r._sum.quantity ?? 0]),
    );
    const repairMap = new Map(
      repairReturnSums.map((r) => [r.orderLineId, r._sum.quantity ?? 0]),
    );

    const ironingApplies =
      order.steps.find((s) => s.type === OrderStepType.IRONING)?.status !==
      OrderStepStatus.SKIPPED;
    const fittingApplies =
      order.steps.find((s) => s.type === OrderStepType.ACCESSORY_FITTING)
        ?.status !== OrderStepStatus.SKIPPED;

    return {
      orderId,
      steps: order.steps.map((st) => ({ type: st.type, status: st.status })),
      lines: order.lines.map((l) => {
        const qc = qcMap.get(l.id) ?? { passed: 0, rejected: 0 };
        const deliveredQty = delMap.get(l.id) ?? 0;
        const workshopOutputQty =
          (releasedMap.get(l.id) ?? 0) + (repairMap.get(l.id) ?? 0);
        const ironedQty = ironMap.get(l.id) ?? 0;
        const packagedQty = packMap.get(l.id) ?? 0;
        const fittedQty = fitMap.get(l.id) ?? 0;

        const qcSources: number[] = [];
        if (ironingApplies) {
          qcSources.push(Math.max(ironedQty, packagedQty));
        }
        if (fittingApplies) {
          qcSources.push(fittedQty);
        }
        const readyTotal =
          qcSources.length > 0 ? Math.min(...qcSources) : workshopOutputQty;

        return {
          id: l.id,
          color: l.color,
          size: l.size,
          orderedQty: l.orderedQty,
          workshopOutputQty,
          ironedQty,
          packagedQty,
          fittedQty,
          availableForIroningQty: Math.max(0, workshopOutputQty - ironedQty),
          availableForPackagingQty: Math.max(
            0,
            workshopOutputQty - packagedQty,
          ),
          availableForFittingQty: Math.max(0, workshopOutputQty - fittedQty),
          readyForQcQty: Math.max(0, readyTotal - (qc.passed + qc.rejected)),
          qcPassedQty: qc.passed,
          qcRejectedQty: qc.rejected,
          readyToDeliverQty: Math.max(0, qc.passed - deliveredQty),
          deliveredQty,
          returnedQty: retMap.get(l.id) ?? 0,
        };
      }),
      deliveries: order.deliveries,
      returns: order.returns,
    };
  }
}
