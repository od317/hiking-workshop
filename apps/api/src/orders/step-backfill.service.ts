import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStepStatus,
  OrderStepType,
  Prisma,
  RecordSource,
  WorkshopLedgerEntryType,
  WorkshopSection,
  WorkshopTransferPool,
  WorkshopTransferTarget,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { syncOrderLineTargetFromCutting } from './cutting-source-of-truth';
import { syncStepCompletion } from './order-step-auto-complete';
import { StepBackfillDto } from './dto/step-backfill.dto';

type AutoCompletableStep = Parameters<typeof syncStepCompletion>[2];

const PIECE_STEPS = new Set<OrderStepType>([
  OrderStepType.CUTTING,
  OrderStepType.WORKSHOP,
  OrderStepType.IRONING,
  OrderStepType.ACCESSORY_FITTING,
  OrderStepType.FINAL_CHECK,
  OrderStepType.DELIVERY,
]);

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

const FALLBACK_WORKSHOP_NAME = 'إدخال مباشر / غير محدد';

export type BackfillPreviewMode =
  'BACKFILL' | 'SEND_ONLY' | 'READY_ONLY' | 'COMPLETE_TARGET';

export interface BackfillStepPreviewItem {
  step: OrderStepType;
  subStage?: 'IRONING' | 'PACKAGING';
  label: string;
  currentQty: number;
  addedQty: number;
  afterQty: number;
  isTarget: boolean;
  mode: BackfillPreviewMode;
  workshopNewBatchQty?: number;
  workshopTransferOnlyQty?: number;
}

export interface StepBackfillPreviewResponse {
  orderId: string;
  targetStep: OrderStepType;
  ironingSubStage: 'IRONING' | 'PACKAGING';
  willCreateLine: boolean;
  line: {
    id: string | null;
    color: string;
    size: string;
    orderedQty: number;
  };
  quantity: number;
  needsWorkshopSelection: boolean;
  stepsToUpdate: BackfillStepPreviewItem[];
  skippedSteps: Array<{ step: OrderStepType; label: string }>;
  warnings: string[];
}

interface LineSnapshot {
  cutQty: number;
  sewingSent: number;
  sewingReceived: number;
  sewingAvailableToSend: number;
  sewingReady: number;
  workshopSentToNext: number;
  ironingQty: number;
  packagingQty: number;
  fittingQty: number;
  qcPassedQty: number;
  deliveredQty: number;
}

const EMPTY_SNAPSHOT: LineSnapshot = {
  cutQty: 0,
  sewingSent: 0,
  sewingReceived: 0,
  sewingAvailableToSend: 0,
  sewingReady: 0,
  workshopSentToNext: 0,
  ironingQty: 0,
  packagingQty: 0,
  fittingQty: 0,
  qcPassedQty: 0,
  deliveredQty: 0,
};

@Injectable()
export class StepBackfillService {
  constructor(private readonly prisma: PrismaService) {}

  private async loadLineSnapshot(
    tx: Prisma.TransactionClient | PrismaService,
    orderLineId: string,
  ): Promise<LineSnapshot> {
    const [
      cutAgg,
      sewingInAgg,
      sewingSentAgg,
      sewingRecAgg,
      sewingOutAvailAgg,
      sewingOutReadyAgg,
      wsNextStepAgg,
      ironAgg,
      packAgg,
      fitAgg,
      qcAgg,
      delAgg,
    ] = await Promise.all([
      tx.cuttingRecord.aggregate({
        where: { orderLineId },
        _sum: { quantity: true },
      }),
      tx.workshopTransfer.aggregate({
        where: {
          orderLineId,
          toTarget: WorkshopTransferTarget.SEWING,
        },
        _sum: { quantity: true },
      }),
      tx.workshopBatch.aggregate({
        where: { orderLineId, section: WorkshopSection.SEWING },
        _sum: { sentQty: true },
      }),
      tx.workshopBatchReceipt.aggregate({
        where: { batch: { orderLineId, section: WorkshopSection.SEWING } },
        _sum: { quantity: true },
      }),
      tx.workshopTransfer.aggregate({
        where: {
          orderLineId,
          fromSection: WorkshopSection.SEWING,
          fromPool: WorkshopTransferPool.AVAILABLE,
        },
        _sum: { quantity: true },
      }),
      tx.workshopTransfer.aggregate({
        where: {
          orderLineId,
          fromSection: WorkshopSection.SEWING,
          fromPool: WorkshopTransferPool.READY,
        },
        _sum: { quantity: true },
      }),
      tx.workshopTransfer.aggregate({
        where: {
          orderLineId,
          toTarget: WorkshopTransferTarget.NEXT_STEP,
        },
        _sum: { quantity: true },
      }),
      tx.ironingRecord.aggregate({
        where: { orderLineId },
        _sum: { quantity: true },
      }),
      tx.packagingRecord.aggregate({
        where: { orderLineId },
        _sum: { quantity: true },
      }),
      tx.accessoryFittingRecord.aggregate({
        where: { orderLineId },
        _sum: { quantity: true },
      }),
      tx.qualityCheck.aggregate({
        where: { orderLineId },
        _sum: { passedQty: true },
      }),
      tx.deliveryItem.aggregate({
        where: { orderLineId },
        _sum: { quantity: true },
      }),
    ]);

    const cutQty = cutAgg._sum.quantity ?? 0;
    const sewingIn = sewingInAgg._sum.quantity ?? 0;
    const sewingSent = sewingSentAgg._sum.sentQty ?? 0;
    const sewingReceived = sewingRecAgg._sum.quantity ?? 0;
    const sewingOutAvail = sewingOutAvailAgg._sum.quantity ?? 0;
    const sewingOutReady = sewingOutReadyAgg._sum.quantity ?? 0;

    return {
      cutQty,
      sewingSent,
      sewingReceived,
      sewingAvailableToSend: Math.max(
        0,
        cutQty + sewingIn - sewingSent - sewingOutAvail,
      ),
      sewingReady: Math.max(0, sewingReceived - sewingOutReady),
      workshopSentToNext: wsNextStepAgg._sum.quantity ?? 0,
      ironingQty: ironAgg._sum.quantity ?? 0,
      packagingQty: packAgg._sum.quantity ?? 0,
      fittingQty: fitAgg._sum.quantity ?? 0,
      qcPassedQty: qcAgg._sum.passedQty ?? 0,
      deliveredQty: delAgg._sum.quantity ?? 0,
    };
  }

  private currentQtyForStep(
    snap: LineSnapshot,
    step: OrderStepType,
    subStage?: 'IRONING' | 'PACKAGING',
  ): number {
    switch (step) {
      case OrderStepType.CUTTING:
        return snap.cutQty;
      case OrderStepType.WORKSHOP:
        return snap.workshopSentToNext;
      case OrderStepType.IRONING:
        return subStage === 'PACKAGING' ? snap.packagingQty : snap.ironingQty;
      case OrderStepType.ACCESSORY_FITTING:
        return snap.fittingQty;
      case OrderStepType.FINAL_CHECK:
        return snap.qcPassedQty;
      case OrderStepType.DELIVERY:
        return snap.deliveredQty;
      default:
        return 0;
    }
  }

  private async buildPlan(
    tx: Prisma.TransactionClient | PrismaService,
    orderId: string,
    dto: StepBackfillDto,
  ) {
    if (!PIECE_STEPS.has(dto.targetStep)) {
      throw new BadRequestException(
        'الإكمال التلقائي متاح فقط لمراحل الكميات (القص، الخياطة، الكوي والامبلاج، تركيب الإكسسوار، الفحص النهائي، التسليم).',
      );
    }

    const order = await tx.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: {
        steps: { orderBy: { sortOrder: 'asc' } },
        lines: true,
      },
    });
    if (!order) throw new NotFoundException('الطلب غير موجود');

    const targetStepRecord = order.steps.find((s) => s.type === dto.targetStep);
    if (!targetStepRecord) {
      throw new BadRequestException('المرحلة المحددة غير موجودة في الطلب');
    }
    if (targetStepRecord.status === OrderStepStatus.SKIPPED) {
      throw new BadRequestException('لا يمكن التسجيل في مرحلة متجاوزة');
    }

    // Resolve existing OrderLine or validate new color/size pair
    let line = dto.orderLineId
      ? (order.lines.find((l) => l.id === dto.orderLineId) ?? null)
      : null;

    let color = line?.color ?? dto.color?.trim() ?? '';
    let size = line?.size ?? dto.size?.trim() ?? '';

    if (!line) {
      if (!color || !size) {
        throw new BadRequestException(
          'يرجى اختيار لون ومقاس موجود أو إدخال اللون والمقاس الجديد',
        );
      }
      line =
        order.lines.find(
          (l) =>
            l.color.trim().toLowerCase() === color.toLowerCase() &&
            l.size.trim().toLowerCase() === size.toLowerCase(),
        ) ?? null;
      if (line) {
        color = line.color;
        size = line.size;
      }
    }

    const snap = line
      ? await this.loadLineSnapshot(tx, line.id)
      : EMPTY_SNAPSHOT;

    const ironingSubStage: 'IRONING' | 'PACKAGING' =
      dto.ironingSubStage ?? 'IRONING';
    const completeTargetStep = dto.completeTargetStep ?? false;

    const targetIdx = order.steps.findIndex((s) => s.type === dto.targetStep);
    const priorSteps = order.steps.slice(0, targetIdx);

    const skippedSteps: Array<{ step: OrderStepType; label: string }> = [];
    const stepsToUpdate: BackfillStepPreviewItem[] = [];

    // ── CASE A: Target step is WORKSHOP ──────────────────────────────────
    // Backfill only the CUTTING deficit and send an unreceived batch (never mark as مستلم).
    if (dto.targetStep === OrderStepType.WORKSHOP) {
      const cutStepBefore = priorSteps.find(
        (s) =>
          s.type === OrderStepType.CUTTING &&
          s.status !== OrderStepStatus.SKIPPED,
      );

      const cutDeficit = Math.max(0, dto.quantity - snap.sewingAvailableToSend);
      if (cutStepBefore && cutDeficit > 0) {
        stepsToUpdate.push({
          step: OrderStepType.CUTTING,
          label: STEP_LABELS.CUTTING,
          currentQty: snap.cutQty,
          addedQty: cutDeficit,
          afterQty: snap.cutQty + cutDeficit,
          isTarget: false,
          mode: 'BACKFILL',
        });
      }

      stepsToUpdate.push({
        step: OrderStepType.WORKSHOP,
        label: STEP_LABELS.WORKSHOP,
        currentQty: snap.sewingSent,
        addedQty: dto.quantity,
        afterQty: snap.sewingSent + dto.quantity,
        isTarget: true,
        mode: 'SEND_ONLY',
      });

      const warnings: string[] = [
        'لن يتم خصم القماش أو الإكسسوارات من المخزون تلقائياً.',
        'ستبقى القطع في مرحلة الخياطة غير مستلمة (عند المشغل أو متوفرة للإرسال) حتى تقوم بالاستلام والفحص لاحقاً.',
      ];
      if (!line) {
        warnings.push(`سيتم إنشاء بند جديد في الطلب: ${color} - مقاس ${size}.`);
      }

      return {
        order,
        existingLine: line,
        color,
        size,
        ironingSubStage,
        preview: {
          orderId: order.id,
          targetStep: dto.targetStep,
          ironingSubStage,
          willCreateLine: !line,
          line: {
            id: line?.id ?? null,
            color,
            size,
            orderedQty: line?.orderedQty ?? 0,
          },
          quantity: dto.quantity,
          needsWorkshopSelection: true,
          stepsToUpdate,
          skippedSteps,
          warnings,
        } satisfies StepBackfillPreviewResponse,
      };
    }

    // ── CASE B: Target step is IRONING / ACCESSORY_FITTING / FINAL_CHECK / DELIVERY / CUTTING ──
    const priorPieceSteps = priorSteps.filter(
      (s) => PIECE_STEPS.has(s.type) && s.status !== OrderStepStatus.SKIPPED,
    );
    const lastPriorPieceStep =
      priorPieceSteps.length > 0
        ? priorPieceSteps[priorPieceSteps.length - 1]
        : null;

    let arrivedAtTarget = 0;
    if (
      dto.targetStep === OrderStepType.IRONING &&
      ironingSubStage === 'PACKAGING'
    ) {
      arrivedAtTarget = snap.ironingQty;
    } else if (lastPriorPieceStep) {
      arrivedAtTarget =
        lastPriorPieceStep.type === OrderStepType.IRONING
          ? snap.packagingQty
          : this.currentQtyForStep(snap, lastPriorPieceStep.type);
    }

    const targetCurrent = this.currentQtyForStep(
      snap,
      dto.targetStep,
      ironingSubStage,
    );

    // When completeTargetStep is false (default), targetTotal is the total brought INTO the target step
    // so prior steps are completed for `dto.quantity` new pieces while the target step itself stays open.
    const targetTotal = completeTargetStep
      ? targetCurrent + dto.quantity
      : arrivedAtTarget + dto.quantity;

    let workshopNewBatchQty = 0;
    let workshopTransferTotal = 0;
    const workshopStepBefore = priorSteps.find(
      (s) =>
        s.type === OrderStepType.WORKSHOP &&
        s.status !== OrderStepStatus.SKIPPED,
    );

    if (workshopStepBefore) {
      workshopTransferTotal = Math.max(
        0,
        targetTotal - snap.workshopSentToNext,
      );
      if (workshopTransferTotal > 0) {
        workshopNewBatchQty = Math.max(
          0,
          workshopTransferTotal - snap.sewingReady,
        );
      }
    }

    for (const st of priorSteps) {
      if (!PIECE_STEPS.has(st.type)) continue;
      if (st.status === OrderStepStatus.SKIPPED) {
        skippedSteps.push({ step: st.type, label: STEP_LABELS[st.type] });
        continue;
      }

      if (st.type === OrderStepType.CUTTING) {
        const cutDeficitForTarget = Math.max(0, targetTotal - snap.cutQty);
        const cutDeficitForSewing = Math.max(
          0,
          workshopNewBatchQty - snap.sewingAvailableToSend,
        );
        const deficit = Math.max(cutDeficitForTarget, cutDeficitForSewing);
        if (deficit > 0) {
          stepsToUpdate.push({
            step: OrderStepType.CUTTING,
            label: STEP_LABELS.CUTTING,
            currentQty: snap.cutQty,
            addedQty: deficit,
            afterQty: snap.cutQty + deficit,
            isTarget: false,
            mode: 'BACKFILL',
          });
        }
        continue;
      }

      if (st.type === OrderStepType.WORKSHOP) {
        if (workshopTransferTotal > 0) {
          const transferOnly = workshopTransferTotal - workshopNewBatchQty;
          stepsToUpdate.push({
            step: OrderStepType.WORKSHOP,
            label: STEP_LABELS.WORKSHOP,
            currentQty: snap.workshopSentToNext,
            addedQty: workshopTransferTotal,
            afterQty: snap.workshopSentToNext + workshopTransferTotal,
            isTarget: false,
            mode: 'BACKFILL',
            workshopNewBatchQty,
            workshopTransferOnlyQty: transferOnly,
          });
        }
        continue;
      }

      if (st.type === OrderStepType.IRONING) {
        const ironDeficit = Math.max(0, targetTotal - snap.ironingQty);
        if (ironDeficit > 0) {
          stepsToUpdate.push({
            step: OrderStepType.IRONING,
            subStage: 'IRONING',
            label: 'الكوي',
            currentQty: snap.ironingQty,
            addedQty: ironDeficit,
            afterQty: snap.ironingQty + ironDeficit,
            isTarget: false,
            mode: 'BACKFILL',
          });
        }
        const packDeficit = Math.max(0, targetTotal - snap.packagingQty);
        if (packDeficit > 0) {
          stepsToUpdate.push({
            step: OrderStepType.IRONING,
            subStage: 'PACKAGING',
            label: 'الامبلاج',
            currentQty: snap.packagingQty,
            addedQty: packDeficit,
            afterQty: snap.packagingQty + packDeficit,
            isTarget: false,
            mode: 'BACKFILL',
          });
        }
        continue;
      }

      const cur = this.currentQtyForStep(snap, st.type);
      const deficit = Math.max(0, targetTotal - cur);
      if (deficit > 0) {
        stepsToUpdate.push({
          step: st.type,
          label: STEP_LABELS[st.type],
          currentQty: cur,
          addedQty: deficit,
          afterQty: cur + deficit,
          isTarget: false,
          mode: 'BACKFILL',
        });
      }
    }

    // If entering at PACKAGING, backfill IRONING (كوي) as the prior sub-stage
    if (
      dto.targetStep === OrderStepType.IRONING &&
      ironingSubStage === 'PACKAGING'
    ) {
      const ironDeficit = Math.max(0, targetTotal - snap.ironingQty);
      if (ironDeficit > 0) {
        stepsToUpdate.push({
          step: OrderStepType.IRONING,
          subStage: 'IRONING',
          label: 'الكوي',
          currentQty: snap.ironingQty,
          addedQty: ironDeficit,
          afterQty: snap.ironingQty + ironDeficit,
          isTarget: false,
          mode: 'BACKFILL',
        });
      }
    }

    // Append target step row (READY_ONLY by default — does NOT mark target step done/received)
    const targetLabel =
      dto.targetStep === OrderStepType.IRONING
        ? ironingSubStage === 'PACKAGING'
          ? 'الامبلاج'
          : 'الكوي'
        : STEP_LABELS[dto.targetStep];

    const targetMode: BackfillPreviewMode =
      completeTargetStep || dto.targetStep === OrderStepType.CUTTING
        ? 'COMPLETE_TARGET'
        : 'READY_ONLY';

    stepsToUpdate.push({
      step: dto.targetStep,
      subStage:
        dto.targetStep === OrderStepType.IRONING ? ironingSubStage : undefined,
      label: targetLabel,
      currentQty: targetCurrent,
      addedQty: dto.quantity,
      afterQty:
        targetMode === 'COMPLETE_TARGET'
          ? targetCurrent + dto.quantity
          : targetCurrent,
      isTarget: true,
      mode: targetMode,
    });

    const warnings: string[] = [
      'لن يتم خصم القماش أو الإكسسوارات من المخزون تلقائياً.',
    ];
    if (targetMode === 'READY_ONLY') {
      warnings.push(
        `لن تُسجَّل القطع كمكتملة أو مستلمة في مرحلة "${targetLabel}" — ستصبح متاحة للعمل فيها مباشرة.`,
      );
    }
    if (!line) {
      warnings.push(`سيتم إنشاء بند جديد في الطلب: ${color} - مقاس ${size}.`);
    }
    if (workshopNewBatchQty > 0) {
      warnings.push(
        'إكمال مرحلة الخياطة السابقة تلقائياً يتجاوز قائمة فحص العيوب ويُعلَّم كإكمال تلقائي.',
      );
    }

    return {
      order,
      existingLine: line,
      color,
      size,
      ironingSubStage,
      preview: {
        orderId: order.id,
        targetStep: dto.targetStep,
        ironingSubStage,
        willCreateLine: !line,
        line: {
          id: line?.id ?? null,
          color,
          size,
          orderedQty: line?.orderedQty ?? 0,
        },
        quantity: dto.quantity,
        needsWorkshopSelection: workshopNewBatchQty > 0,
        stepsToUpdate,
        skippedSteps,
        warnings,
      } satisfies StepBackfillPreviewResponse,
    };
  }

  // ────────────────────────────────────────────────────────────────────────
  // 1. DRY-RUN PREVIEW
  // ────────────────────────────────────────────────────────────────────────
  async preview(
    orderId: string,
    dto: StepBackfillDto,
  ): Promise<StepBackfillPreviewResponse> {
    const plan = await this.buildPlan(this.prisma, orderId, dto);
    return plan.preview;
  }

  // ────────────────────────────────────────────────────────────────────────
  // 2. TRANSACTIONAL COMMIT
  // ────────────────────────────────────────────────────────────────────────
  async commit(orderId: string, dto: StepBackfillDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await this.buildPlan(tx, orderId, dto);
      const backfillGroupId = randomUUID();
      const backfillNote = `إكمال تلقائي من مرحلة ${
        dto.targetStep === OrderStepType.IRONING
          ? plan.ironingSubStage === 'PACKAGING'
            ? 'الامبلاج'
            : 'الكوي'
          : STEP_LABELS[dto.targetStep]
      }`;

      // 1) Resolve or create OrderLine
      let orderLineId = plan.existingLine?.id;
      if (!orderLineId) {
        const createdLine = await tx.orderLine.create({
          data: {
            orderId,
            color: plan.color,
            size: plan.size,
            orderedQty: 0,
          },
          select: { id: true },
        });
        orderLineId = createdLine.id;
      }

      // 2) Resolve workshop helper
      const resolveWorkshopId = async (): Promise<string> => {
        if (dto.workshopId) {
          const ws = await tx.workshop.findFirst({
            where: { id: dto.workshopId, deletedAt: null },
            select: { id: true },
          });
          if (!ws) throw new NotFoundException('المشغل المحدد غير موجود');
          return ws.id;
        }
        const existingFallback = await tx.workshop.findFirst({
          where: { name: FALLBACK_WORKSHOP_NAME, deletedAt: null },
          select: { id: true },
        });
        if (existingFallback) return existingFallback.id;

        const createdFallback = await tx.workshop.create({
          data: {
            name: FALLBACK_WORKSHOP_NAME,
            note: 'مشغل افتراضي للكميات المدخلة عبر الإكمال التلقائي',
            createdById: userId,
          },
          select: { id: true },
        });
        return createdFallback.id;
      };

      const touchedStepTypes = new Set<OrderStepType>();
      const rate = dto.workshopRatePerPieceMinor ?? 0;

      // 3) Apply every planned step in order
      for (const item of plan.preview.stepsToUpdate) {
        touchedStepTypes.add(item.step);

        // READY_ONLY: pieces arrived at this step, do NOT mark them done/received here
        if (item.mode === 'READY_ONLY') {
          continue;
        }

        const source = item.isTarget
          ? RecordSource.MANUAL
          : RecordSource.AUTO_BACKFILL;
        const rowNote = item.isTarget ? dto.note?.trim() || null : backfillNote;

        switch (item.step) {
          case OrderStepType.CUTTING: {
            await tx.cuttingRecord.create({
              data: {
                orderLineId,
                quantity: item.addedQty,
                note: rowNote,
                source,
                backfillGroupId,
                createdById: userId,
              },
            });
            break;
          }

          case OrderStepType.WORKSHOP: {
            // Target WORKSHOP (SEND_ONLY): create an unreceived batch ONLY if a workshop was selected.
            // Never create WorkshopBatchReceipt, ledger CHARGE, or NEXT_STEP transfer here.
            if (item.mode === 'SEND_ONLY') {
              if (dto.workshopId && item.addedQty > 0) {
                const workshopId = await resolveWorkshopId();
                await tx.workshopBatch.create({
                  data: {
                    orderId,
                    orderLineId,
                    workshopId,
                    section: WorkshopSection.SEWING,
                    sentQty: item.addedQty,
                    ratePerPieceMinor: rate,
                    note: rowNote,
                    source: RecordSource.MANUAL,
                    backfillGroupId,
                    createdById: userId,
                  },
                });
              }
              break;
            }

            // Prior WORKSHOP (BACKFILL): pieces already finished sewing to reach a later step.
            const newBatchQty = item.workshopNewBatchQty ?? item.addedQty;
            if (newBatchQty > 0) {
              const workshopId = await resolveWorkshopId();
              const batch = await tx.workshopBatch.create({
                data: {
                  orderId,
                  orderLineId,
                  workshopId,
                  section: WorkshopSection.SEWING,
                  sentQty: newBatchQty,
                  ratePerPieceMinor: rate,
                  note: rowNote,
                  source,
                  backfillGroupId,
                  createdById: userId,
                },
              });

              await tx.workshopBatchReceipt.create({
                data: {
                  batchId: batch.id,
                  quantity: newBatchQty,
                  note: rowNote,
                  source,
                  backfillGroupId,
                  createdById: userId,
                },
              });

              if (rate > 0) {
                await tx.workshopLedgerEntry.create({
                  data: {
                    workshopId,
                    type: WorkshopLedgerEntryType.CHARGE,
                    amountMinor: newBatchQty * rate,
                    batchId: batch.id,
                    note: rowNote ?? `إكمال تلقائي ${newBatchQty} قطعة`,
                    createdById: userId,
                  },
                });
              }
            }

            if (item.addedQty > 0) {
              await tx.workshopTransfer.create({
                data: {
                  orderId,
                  orderLineId,
                  fromSection: WorkshopSection.SEWING,
                  fromPool: WorkshopTransferPool.READY,
                  toTarget: WorkshopTransferTarget.NEXT_STEP,
                  quantity: item.addedQty,
                  note: backfillNote,
                  source: RecordSource.AUTO_BACKFILL,
                  backfillGroupId,
                  createdById: userId,
                },
              });
            }
            break;
          }

          case OrderStepType.IRONING: {
            if (item.subStage === 'PACKAGING') {
              await tx.packagingRecord.create({
                data: {
                  orderLineId,
                  quantity: item.addedQty,
                  note: rowNote,
                  source,
                  backfillGroupId,
                  createdById: userId,
                },
              });
            } else {
              await tx.ironingRecord.create({
                data: {
                  orderLineId,
                  quantity: item.addedQty,
                  note: rowNote,
                  source,
                  backfillGroupId,
                  createdById: userId,
                },
              });
            }
            break;
          }

          case OrderStepType.ACCESSORY_FITTING: {
            await tx.accessoryFittingRecord.create({
              data: {
                orderLineId,
                quantity: item.addedQty,
                note: rowNote,
                source,
                backfillGroupId,
                createdById: userId,
              },
            });
            break;
          }

          case OrderStepType.FINAL_CHECK: {
            await tx.qualityCheck.create({
              data: {
                orderLineId,
                passedQty: item.addedQty,
                rejectedQty: 0,
                note: rowNote,
                source,
                backfillGroupId,
                createdById: userId,
              },
            });
            break;
          }

          case OrderStepType.DELIVERY: {
            await tx.delivery.create({
              data: {
                orderId,
                note: rowNote,
                source,
                backfillGroupId,
                createdById: userId,
                items: {
                  create: {
                    orderLineId,
                    quantity: item.addedQty,
                  },
                },
              },
            });
            break;
          }
        }
      }

      // 4) Sync orderedQty (مطلوب) from Cutting as the source of truth
      await syncOrderLineTargetFromCutting(tx, orderId, orderLineId);

      // 5) Ensure touched steps are IN_PROGRESS (and never falsely DONE on an open target step)
      for (const stType of touchedStepTypes) {
        await tx.orderStep.updateMany({
          where: {
            orderId,
            type: stType,
            status: OrderStepStatus.NOT_STARTED,
          },
          data: {
            status: OrderStepStatus.IN_PROGRESS,
            startedAt: new Date(),
            version: { increment: 1 },
          },
        });
        await syncStepCompletion(tx, orderId, stType as AutoCompletableStep);
      }

      if (!dto.completeTargetStep && dto.targetStep !== OrderStepType.CUTTING) {
        await tx.orderStep.updateMany({
          where: {
            orderId,
            type: dto.targetStep,
            status: OrderStepStatus.DONE,
          },
          data: {
            status: OrderStepStatus.IN_PROGRESS,
            doneAt: null,
            version: { increment: 1 },
          },
        });
      }

      return {
        backfillGroupId,
        orderLineId,
        applied: plan.preview.stepsToUpdate,
      };
    });
  }

  // ────────────────────────────────────────────────────────────────────────
  // 3. ATOMIC UNDO BY backfillGroupId
  // ────────────────────────────────────────────────────────────────────────
  async undo(orderId: string, backfillGroupId: string) {
    return this.prisma.$transaction(async (tx) => {
      const undoneCuts = await tx.cuttingRecord.findMany({
        where: { backfillGroupId, orderLine: { orderId } },
        select: { orderLineId: true, quantity: true },
      });
      const undoneCutByLine = new Map<string, number>();
      for (const c of undoneCuts) {
        undoneCutByLine.set(
          c.orderLineId,
          (undoneCutByLine.get(c.orderLineId) ?? 0) + c.quantity,
        );
      }

      const deliveries = await tx.delivery.findMany({
        where: { orderId, backfillGroupId },
        select: { id: true },
      });
      if (deliveries.length > 0) {
        await tx.deliveryItem.deleteMany({
          where: { deliveryId: { in: deliveries.map((d) => d.id) } },
        });
        await tx.delivery.deleteMany({
          where: { id: { in: deliveries.map((d) => d.id) } },
        });
      }

      const batches = await tx.workshopBatch.findMany({
        where: { orderId, backfillGroupId },
        select: { id: true },
      });
      if (batches.length > 0) {
        const batchIds = batches.map((b) => b.id);
        await tx.workshopLedgerEntry.deleteMany({
          where: { batchId: { in: batchIds } },
        });
        await tx.workshopBatchReceipt.deleteMany({
          where: { batchId: { in: batchIds } },
        });
        await tx.workshopBatch.deleteMany({
          where: { id: { in: batchIds } },
        });
      }

      await Promise.all([
        tx.workshopTransfer.deleteMany({ where: { orderId, backfillGroupId } }),
        tx.qualityCheck.deleteMany({
          where: { backfillGroupId, orderLine: { orderId } },
        }),
        tx.accessoryFittingRecord.deleteMany({
          where: { backfillGroupId, orderLine: { orderId } },
        }),
        tx.packagingRecord.deleteMany({
          where: { backfillGroupId, orderLine: { orderId } },
        }),
        tx.ironingRecord.deleteMany({
          where: { backfillGroupId, orderLine: { orderId } },
        }),
        tx.cuttingRecord.deleteMany({
          where: { backfillGroupId, orderLine: { orderId } },
        }),
      ]);

      for (const [lineId, qty] of undoneCutByLine.entries()) {
        if (qty > 0) {
          await syncOrderLineTargetFromCutting(tx, orderId, lineId, {
            shrinkBy: qty,
          });
        }
      }

      return { undone: true, backfillGroupId };
    });
  }
}
