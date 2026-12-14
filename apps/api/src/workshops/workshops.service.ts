import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReceiveBatchDto, ReceiveDestination } from './dto/receive-batch.dto';
import { CreateWorkshopTransferDto } from './dto/create-transfer.dto';
import {
  OrderStepStatus,
  OrderStepType,
  Prisma,
  WorkshopLedgerEntryType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { findUnmetDependencies } from '../orders/order-step-rules';
import { CreateWorkshopDto } from './dto/create-workshop.dto';
import { CreateBatchDto } from './dto/create-batch.dto';
import { CreateWorkshopPaymentDto } from './dto/create-payment.dto';
import {
  WorkshopSection,
  WorkshopTransferTarget,
  WorkshopTransferPool,
} from '@prisma/client';
import { syncStepCompletion } from '../orders/order-step-auto-complete';

@Injectable()
export class WorkshopsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateWorkshopDto, userId: string) {
    return this.prisma.workshop.create({
      data: {
        name: dto.name.trim(),
        phone: dto.phone?.trim(),
        address: dto.address?.trim(),
        note: dto.note?.trim(),
        createdById: userId,
      },
    });
  }

  private async getLineSectionStats(
    tx: Prisma.TransactionClient | PrismaService,
    orderLineId: string,
    section: WorkshopSection,
  ) {
    const [cutAgg, inAgg, sentAgg, receivedAgg, outAvailableAgg, outReadyAgg] =
      await Promise.all([
        section === WorkshopSection.SEWING
          ? tx.cuttingRecord.aggregate({
              where: { orderLineId },
              _sum: { quantity: true },
            })
          : Promise.resolve({ _sum: { quantity: 0 } }),
        tx.workshopTransfer.aggregate({
          where: {
            orderLineId,
            toTarget: section as unknown as WorkshopTransferTarget,
          },
          _sum: { quantity: true },
        }),
        tx.workshopBatch.aggregate({
          where: { orderLineId, section },
          _sum: { sentQty: true },
        }),
        tx.workshopBatchReceipt.aggregate({
          where: { batch: { orderLineId, section } },
          _sum: { quantity: true },
        }),
        tx.workshopTransfer.aggregate({
          where: {
            orderLineId,
            fromSection: section,
            fromPool: WorkshopTransferPool.AVAILABLE,
          },
          _sum: { quantity: true },
        }),
        tx.workshopTransfer.aggregate({
          where: {
            orderLineId,
            fromSection: section,
            fromPool: WorkshopTransferPool.READY,
          },
          _sum: { quantity: true },
        }),
      ]);

    const cutQty = cutAgg._sum.quantity ?? 0;
    const transferredIn = inAgg._sum.quantity ?? 0;
    const sent = sentAgg._sum.sentQty ?? 0;
    const received = receivedAgg._sum.quantity ?? 0;
    const outAvailable = outAvailableAgg._sum.quantity ?? 0;
    const outReady = outReadyAgg._sum.quantity ?? 0;

    return {
      availableToSend: Math.max(
        0,
        cutQty + transferredIn - sent - outAvailable,
      ),
      atWorkshop: Math.max(0, sent - received),
      ready: Math.max(0, received - outReady),
      sent,
      received,
    };
  }

  async findAll(search?: string) {
    const workshops = await this.prisma.workshop.findMany({
      where: {
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    if (workshops.length === 0) return [];

    const sums = await this.prisma.workshopLedgerEntry.groupBy({
      by: ['workshopId'],
      where: { workshopId: { in: workshops.map((w) => w.id) } },
      _sum: { amountMinor: true },
    });
    const balanceMap = new Map(
      sums.map((s) => [s.workshopId, s._sum.amountMinor ?? 0]),
    );

    return workshops.map((w) => ({
      ...w,
      balanceMinor: balanceMap.get(w.id) ?? 0,
    }));
  }

  async findOne(id: string) {
    const workshop = await this.prisma.workshop.findFirst({
      where: { id, deletedAt: null },
      include: {
        ledgerEntries: { orderBy: { createdAt: 'desc' }, take: 50 },
        batches: {
          orderBy: { createdAt: 'desc' },
          include: {
            order: { select: { id: true, orderNumber: true, title: true } },
            orderLine: { select: { id: true, color: true, size: true } },
            receipts: true,
          },
        },
      },
    });
    if (!workshop) throw new NotFoundException('Workshop not found');

    const agg = await this.prisma.workshopLedgerEntry.aggregate({
      where: { workshopId: id },
      _sum: { amountMinor: true },
    });

    return {
      ...workshop,
      balanceMinor: agg._sum.amountMinor ?? 0,
      batches: workshop.batches.map((b) => {
        const receivedQty = b.receipts.reduce((sum, r) => sum + r.quantity, 0);
        return {
          ...b,
          receivedQty,
          remainingQty: Math.max(0, b.sentQty - receivedQty),
        };
      }),
    };
  }

  async createBatch(orderId: string, dto: CreateBatchDto, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { steps: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const unmet = findUnmetDependencies(
      OrderStepType.WORKSHOP,
      OrderStepStatus.IN_PROGRESS,
      order.steps,
    );
    if (unmet.length > 0) {
      throw new BadRequestException(
        `Cannot send to workshop; unmet prerequisites: ${unmet.join(', ')}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const [line, workshop] = await Promise.all([
        tx.orderLine.findFirst({
          where: { id: dto.orderLineId, orderId },
        }),
        tx.workshop.findFirst({
          where: { id: dto.workshopId, deletedAt: null },
        }),
      ]);
      if (!line) throw new NotFoundException('Order line not found on order');
      if (!workshop) throw new NotFoundException('Workshop not found');

      const section = dto.section ?? WorkshopSection.SEWING;
      let stats = await this.getLineSectionStats(
        tx,
        dto.orderLineId,
        section,
      );

      if (
        dto.sentQty > stats.availableToSend &&
        dto.autoCompletePrevious &&
        section === WorkshopSection.SEWING
      ) {
        const deficit = dto.sentQty - stats.availableToSend;
        await tx.cuttingRecord.create({
          data: {
            orderLineId: dto.orderLineId,
            quantity: deficit,
            note: 'إكمال تلقائي من مرحلة الخياطة',
            createdById: userId,
          },
        });
        await syncStepCompletion(tx, orderId, 'CUTTING');
        stats = await this.getLineSectionStats(
          tx,
          dto.orderLineId,
          section,
        );
      }

      if (dto.sentQty > stats.availableToSend) {
        throw new BadRequestException(
          `لا يمكن إرسال ${dto.sentQty} قطعة. المتوفر للإرسال في هذا القسم هو ${stats.availableToSend} قطعة فقط.`,
        );
      }

      const batch = await tx.workshopBatch.create({
        data: {
          orderId,
          orderLineId: dto.orderLineId,
          workshopId: dto.workshopId,
          section,
          sentQty: dto.sentQty,
          ratePerPieceMinor: dto.ratePerPieceMinor,
          note: dto.note?.trim(),
          createdById: userId,
        },
        include: {
          workshop: { select: { id: true, name: true } },
          orderLine: { select: { id: true, color: true, size: true } },
        },
      });

      const workshopStep = order.steps.find(
        (s) => s.type === OrderStepType.WORKSHOP,
      );
      if (workshopStep && workshopStep.status === OrderStepStatus.NOT_STARTED) {
        await tx.orderStep.update({
          where: { id: workshopStep.id },
          data: {
            status: OrderStepStatus.IN_PROGRESS,
            startedAt: new Date(),
            version: { increment: 1 },
          },
        });
      }

      return { ...batch, receivedQty: 0, remainingQty: batch.sentQty };
    });
  }

  async listOrderBatches(orderId: string) {
    const batches = await this.prisma.workshopBatch.findMany({
      where: { orderId },
      include: {
        workshop: { select: { id: true, name: true } },
        orderLine: { select: { id: true, color: true, size: true } },
        receipts: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return batches.map((b) => {
      const receivedQty = b.receipts.reduce((sum, r) => sum + r.quantity, 0);
      return {
        ...b,
        receivedQty,
        remainingQty: Math.max(0, b.sentQty - receivedQty),
      };
    });
  }

  async receiveFromBatch(
    batchId: string,
    dto: ReceiveBatchDto,
    userId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.workshopBatch.findUnique({
        where: { id: batchId },
        include: { receipts: true },
      });
      if (!batch) throw new NotFoundException('Workshop batch not found');

      const alreadyReceived = batch.receipts.reduce(
        (sum, r) => sum + r.quantity,
        0,
      );
      const remaining = batch.sentQty - alreadyReceived;

      if (dto.quantity > remaining) {
        throw new BadRequestException(
          `Cannot receive ${dto.quantity} pieces. Only ${remaining} remaining in this batch.`,
        );
      }

      const receipt = await tx.workshopBatchReceipt.create({
        data: {
          batchId,
          quantity: dto.quantity,
          note: dto.note?.trim(),
          createdById: userId,
        },
      });

      const chargeMinor = dto.quantity * batch.ratePerPieceMinor;
      let ledgerEntry = null;
      if (chargeMinor > 0) {
        ledgerEntry = await tx.workshopLedgerEntry.create({
          data: {
            workshopId: batch.workshopId,
            type: WorkshopLedgerEntryType.CHARGE,
            amountMinor: chargeMinor,
            batchId: batch.id,
            note:
              dto.note?.trim() ??
              `Received ${dto.quantity} pcs @ ${batch.ratePerPieceMinor}`,
            createdById: userId,
          },
        });
      }

      const dest = dto.destination ?? ReceiveDestination.READY;
      let transfer: Awaited<
        ReturnType<typeof tx.workshopTransfer.create>
      > | null = null;

      if (dest !== ReceiveDestination.READY) {
        if (dest === (batch.section as unknown as ReceiveDestination)) {
          throw new BadRequestException('لا يمكن التحويل إلى نفس القسم');
        }
        const defaultNote =
          dest === ReceiveDestination.BUTTONHOLES
            ? 'غير جاهز — يحتاج عراوي'
            : dest === ReceiveDestination.SEWING
              ? 'غير جاهز — يحتاج خياطة وتجميع'
              : 'إرسال للمرحلة التالية';

        transfer = await tx.workshopTransfer.create({
          data: {
            orderId: batch.orderId,
            orderLineId: batch.orderLineId,
            fromSection: batch.section,
            toTarget: dest as unknown as WorkshopTransferTarget,
            quantity: dto.quantity,
            note: dto.note?.trim() || defaultNote,
            createdById: userId,
          },
        });

        if (dest === ReceiveDestination.NEXT_STEP) {
          await syncStepCompletion(tx, batch.orderId, 'WORKSHOP');
        }
      }

      const newReceived = alreadyReceived + dto.quantity;
      return {
        receipt,
        ledgerEntry,
        transfer,
        batchSummary: {
          batchId: batch.id,
          sentQty: batch.sentQty,
          receivedQty: newReceived,
          remainingQty: batch.sentQty - newReceived,
        },
      };
    });
  }

  async createTransfer(
    orderId: string,
    dto: CreateWorkshopTransferDto,
    userId: string,
  ) {
    const fromPool = dto.fromPool ?? WorkshopTransferPool.READY;

    if (dto.fromSection === (dto.toTarget as unknown as WorkshopSection)) {
      throw new BadRequestException('لا يمكن النقل إلى نفس القسم');
    }
    if (
      fromPool === WorkshopTransferPool.AVAILABLE &&
      dto.toTarget === WorkshopTransferTarget.NEXT_STEP
    ) {
      throw new BadRequestException(
        'لا يمكن إرسال قطع للمرحلة التالية قبل إنجازها في المشغل',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const line = await tx.orderLine.findFirst({
        where: { id: dto.orderLineId, orderId },
        select: { id: true },
      });
      if (!line) throw new NotFoundException('Order line not found on order');

      const stats = await this.getLineSectionStats(
        tx,
        dto.orderLineId,
        dto.fromSection,
      );

      const maxQty =
        fromPool === WorkshopTransferPool.AVAILABLE
          ? stats.availableToSend
          : stats.ready;

      if (dto.quantity > maxQty) {
        throw new BadRequestException(
          `لا يمكن نقل ${dto.quantity} قطعة. المتاح حالياً هو ${maxQty} قطعة فقط.`,
        );
      }

      const transfer = await tx.workshopTransfer.create({
        data: {
          orderId,
          orderLineId: dto.orderLineId,
          fromSection: dto.fromSection,
          fromPool,
          toTarget: dto.toTarget,
          quantity: dto.quantity,
          note: dto.note?.trim() || null,
          createdById: userId,
        },
      });

      if (dto.toTarget === WorkshopTransferTarget.NEXT_STEP) {
        await syncStepCompletion(tx, orderId, 'WORKSHOP');
      }

      return transfer;
    });
  }

  async getOrderWorkshopSummary(orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: {
        lines: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const [batches, transfers] = await Promise.all([
      this.listOrderBatches(orderId),
      this.prisma.workshopTransfer.findMany({
        where: { orderId },
        include: {
          orderLine: { select: { id: true, color: true, size: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const lines = await Promise.all(
      order.lines.map(async (l) => {
        const [sewing, buttonholes, nextStepAgg] = await Promise.all([
          this.getLineSectionStats(this.prisma, l.id, WorkshopSection.SEWING),
          this.getLineSectionStats(
            this.prisma,
            l.id,
            WorkshopSection.BUTTONHOLES,
          ),
          this.prisma.workshopTransfer.aggregate({
            where: {
              orderLineId: l.id,
              toTarget: WorkshopTransferTarget.NEXT_STEP,
            },
            _sum: { quantity: true },
          }),
        ]);

        return {
          id: l.id,
          color: l.color,
          size: l.size,
          orderedQty: l.orderedQty,
          sewing,
          buttonholes,
          sentToNextStep: nextStepAgg._sum.quantity ?? 0,
        };
      }),
    );

    return { orderId, lines, batches, transfers };
  }

  async recordPayment(
    workshopId: string,
    dto: CreateWorkshopPaymentDto,
    userId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const workshop = await tx.workshop.findFirst({
        where: { id: workshopId, deletedAt: null },
        select: { id: true },
      });
      if (!workshop) throw new NotFoundException('Workshop not found');

      const entry = await tx.workshopLedgerEntry.create({
        data: {
          workshopId,
          type: WorkshopLedgerEntryType.PAYMENT,
          amountMinor: -dto.amountMinor,
          note: dto.note?.trim(),
          createdById: userId,
        },
      });

      const agg = await tx.workshopLedgerEntry.aggregate({
        where: { workshopId },
        _sum: { amountMinor: true },
      });

      return {
        entry,
        balanceMinor: agg._sum.amountMinor ?? 0,
      };
    });
  }
}
