import * as fs from 'node:fs';
import * as fsp from 'node:fs/promises';
import * as path from 'node:path';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStepStatus, OrderStepType, SampleStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { findUnmetDependencies } from '../orders/order-step-rules';
import { CreatePatternDto } from './dto/create-pattern.dto';
import { CreateSampleDto } from './dto/create-sample.dto';
import { DecideSampleDto } from './dto/decide-sample.dto';
import { UpdatePatternDto } from './dto/update-pattern.dto';
import { UpdateSampleDto } from './dto/update-sample.dto';

const ALLOWED_PATTERN_EXTS = new Set(['.plt', '.zip']);

/** Include clause for pattern attachments that skips soft-deleted attachments. */
const livePatternAttachmentsInclude = {
  where: { attachment: { deletedAt: null } },
  include: { attachment: true },
} as const;

@Injectable()
export class DesignService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizePatternFiles(dto: {
    files?: Array<{ attachmentId: string; note?: string | null }>;
    attachmentIds?: string[];
  }): Array<{ attachmentId: string; note: string | null }> {
    const map = new Map<string, string | null>();
    for (const f of dto.files ?? []) {
      map.set(f.attachmentId, f.note?.trim() || null);
    }
    for (const id of dto.attachmentIds ?? []) {
      if (!map.has(id)) map.set(id, null);
    }
    return [...map.entries()].map(([attachmentId, note]) => ({
      attachmentId,
      note,
    }));
  }

  private async validatePatternAttachments(
    tx:
      | PrismaService
      | Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    items: Array<{ attachmentId: string; note: string | null }>,
  ) {
    if (items.length === 0) return;
    const attachments = await tx.attachment.findMany({
      where: { id: { in: items.map((i) => i.attachmentId) }, deletedAt: null },
      select: { id: true, key: true },
    });
    if (attachments.length !== items.length) {
      throw new BadRequestException('One or more attachments were not found');
    }
    for (const att of attachments) {
      const ext = path.extname(att.key || '').toLowerCase();
      if (ext && !ALLOWED_PATTERN_EXTS.has(ext)) {
        throw new BadRequestException(
          `Only .plt and .zip files are allowed for pattern files (got ${ext})`,
        );
      }
    }
  }

  async createPattern(orderId: string, dto: CreatePatternDto, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { steps: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const fileItems = this.normalizePatternFiles(dto);

    return this.prisma.$transaction(async (tx) => {
      await this.validatePatternAttachments(tx, fileItems);

      const latest = await tx.pattern.findFirst({
        where: { orderId },
        orderBy: { versionNum: 'desc' },
        select: { versionNum: true },
      });
      const versionNum = (latest?.versionNum ?? 0) + 1;

      const pattern = await tx.pattern.create({
        data: {
          orderId,
          versionNum,
          designerName: dto.designerName?.trim() || null,
          receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : null,
          stepDate: dto.stepDate ? new Date(dto.stepDate) : null,
          spreadingLocation: dto.spreadingLocation?.trim() || null,
          spreadingDate: dto.spreadingDate ? new Date(dto.spreadingDate) : null,
          length: dto.length ?? null,
          width: dto.width ?? null,
          size: dto.size?.trim() || null,
          note: dto.note?.trim() || null,
          createdById: userId,
          ...(fileItems.length
            ? {
                attachments: {
                  create: fileItems.map((f) => ({
                    attachmentId: f.attachmentId,
                    note: f.note,
                  })),
                },
              }
            : {}),
        },
        include: { attachments: livePatternAttachmentsInclude },
      });

      const patternStep = order.steps.find(
        (s) => s.type === OrderStepType.PATTERN,
      );
      if (patternStep && patternStep.status !== OrderStepStatus.DONE) {
        const now = new Date();
        await tx.orderStep.update({
          where: { id: patternStep.id },
          data: {
            status: OrderStepStatus.DONE,
            startedAt: patternStep.startedAt ?? now,
            doneAt: now,
            version: { increment: 1 },
          },
        });
      }

      return pattern;
    });
  }

  listPatterns(orderId: string) {
    return this.prisma.pattern.findMany({
      where: { orderId, deletedAt: null },
      orderBy: { versionNum: 'desc' },
      include: { attachments: livePatternAttachmentsInclude },
    });
  }

  async updatePattern(id: string, dto: UpdatePatternDto) {
    const existing = await this.prisma.pattern.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Pattern not found');

    const hasFiles = dto.files !== undefined;
    const fileItems = hasFiles ? this.normalizePatternFiles(dto) : [];

    return this.prisma.$transaction(async (tx) => {
      if (hasFiles) {
        await this.validatePatternAttachments(tx, fileItems);
        await tx.patternAttachment.deleteMany({
          where: {
            patternId: id,
            OR: [
              { attachment: { key: { endsWith: '.plt' } } },
              { attachment: { key: { endsWith: '.zip' } } },
            ],
          },
        });
      }

      return tx.pattern.update({
        where: { id },
        data: {
          ...(dto.designerName !== undefined
            ? { designerName: dto.designerName?.trim() || null }
            : {}),
          ...(dto.receivedAt !== undefined
            ? { receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : null }
            : {}),
          ...(dto.stepDate !== undefined
            ? { stepDate: dto.stepDate ? new Date(dto.stepDate) : null }
            : {}),
          ...(dto.spreadingLocation !== undefined
            ? { spreadingLocation: dto.spreadingLocation?.trim() || null }
            : {}),
          ...(dto.spreadingDate !== undefined
            ? {
                spreadingDate: dto.spreadingDate
                  ? new Date(dto.spreadingDate)
                  : null,
              }
            : {}),
          ...(dto.length !== undefined ? { length: dto.length ?? null } : {}),
          ...(dto.width !== undefined ? { width: dto.width ?? null } : {}),
          ...(dto.size !== undefined ? { size: dto.size?.trim() || null } : {}),
          ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}),
          ...(hasFiles && fileItems.length
            ? {
                attachments: {
                  create: fileItems.map((f) => ({
                    attachmentId: f.attachmentId,
                    note: f.note,
                  })),
                },
              }
            : {}),
          version: { increment: 1 },
        },
        include: { attachments: livePatternAttachmentsInclude },
      });
    });
  }

  async deletePattern(id: string) {
    const existing = await this.prisma.pattern.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Pattern not found');

    await this.prisma.pattern.update({
      where: { id },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    return { deleted: true };
  }

  async getPatternAttachmentDownload(patternId: string, attachmentId: string) {
    const link = await this.prisma.patternAttachment.findFirst({
      where: {
        patternId,
        attachmentId,
        pattern: { deletedAt: null },
        attachment: { deletedAt: null },
      },
      include: { attachment: true },
    });
    if (!link?.attachment) {
      throw new NotFoundException('Pattern file not found');
    }

    const uploadDir =
      process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads');
    const safeName = path.basename(link.attachment.key);
    const fullPath = path.join(uploadDir, safeName);

    try {
      await fsp.access(fullPath);
    } catch {
      throw new NotFoundException('File missing on disk');
    }

    return {
      stream: fs.createReadStream(fullPath),
      fileName: safeName,
      mimeType: link.attachment.mimeType || 'application/octet-stream',
    };
  }

  async createSample(orderId: string, dto: CreateSampleDto, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { steps: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const unmet = findUnmetDependencies(
      OrderStepType.SAMPLE,
      OrderStepStatus.IN_PROGRESS,
      order.steps,
    );
    if (unmet.length > 0) {
      throw new BadRequestException(
        `Cannot create sample; unmet prerequisites: ${unmet.join(', ')}`,
      );
    }

    const activeSample = await this.prisma.sample.findFirst({
      where: {
        orderId,
        deletedAt: null,
        status: { in: [SampleStatus.PENDING, SampleStatus.APPROVED] },
      },
    });
    if (activeSample?.status === SampleStatus.PENDING) {
      throw new BadRequestException(
        'A pending sample already exists. Approve or reject it before creating a new attempt.',
      );
    }
    if (activeSample?.status === SampleStatus.APPROVED) {
      throw new BadRequestException(
        'A sample has already been approved for this order.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.sample.findFirst({
        where: { orderId },
        orderBy: { attemptNum: 'desc' },
        select: { attemptNum: true },
      });
      const attemptNum = (latest?.attemptNum ?? 0) + 1;

      const sample = await tx.sample.create({
        data: {
          orderId,
          attemptNum,
          status: SampleStatus.PENDING,
          performedBy: dto.performedBy?.trim() || null,
          sampleDate: dto.sampleDate ? new Date(dto.sampleDate) : new Date(),
          note: dto.note?.trim() || null,
          decisionNote: dto.decisionNote?.trim() || null,
          createdById: userId,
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
        include: { attachments: { include: { attachment: true } } },
      });

      const sampleStep = order.steps.find(
        (s) => s.type === OrderStepType.SAMPLE,
      );
      if (sampleStep && sampleStep.status !== OrderStepStatus.IN_PROGRESS) {
        const now = new Date();
        await tx.orderStep.update({
          where: { id: sampleStep.id },
          data: {
            status: OrderStepStatus.IN_PROGRESS,
            startedAt: sampleStep.startedAt ?? now,
            doneAt: null,
            version: { increment: 1 },
          },
        });
      }

      return sample;
    });
  }

  listSamples(orderId: string) {
    return this.prisma.sample.findMany({
      where: { orderId, deletedAt: null },
      orderBy: { attemptNum: 'desc' },
      include: { attachments: { include: { attachment: true } } },
    });
  }

  async decideSample(sampleId: string, dto: DecideSampleDto, userId: string) {
    const sample = await this.prisma.sample.findFirst({
      where: { id: sampleId, deletedAt: null },
      include: { order: { include: { steps: true } } },
    });
    if (!sample) throw new NotFoundException('Sample not found');
    if (sample.status !== SampleStatus.PENDING) {
      throw new BadRequestException('Sample has already been decided');
    }

    const now = new Date();
    const newStatus =
      dto.decision === 'APPROVED'
        ? SampleStatus.APPROVED
        : SampleStatus.REJECTED;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.sample.update({
        where: { id: sampleId },
        data: {
          status: newStatus,
          ...(dto.note?.trim() ? { decisionNote: dto.note.trim() } : {}),
          decidedAt: now,
          decidedById: userId,
          version: { increment: 1 },
        },
        include: { attachments: { include: { attachment: true } } },
      });

      const sampleStep = sample.order.steps.find(
        (s) => s.type === OrderStepType.SAMPLE,
      );
      if (sampleStep) {
        await tx.orderStep.update({
          where: { id: sampleStep.id },
          data: {
            status:
              newStatus === SampleStatus.APPROVED
                ? OrderStepStatus.DONE
                : OrderStepStatus.IN_PROGRESS,
            doneAt: newStatus === SampleStatus.APPROVED ? now : null,
            version: { increment: 1 },
          },
        });
      }

      return updated;
    });
  }

  async updateSample(id: string, dto: UpdateSampleDto) {
    const existing = await this.prisma.sample.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Sample not found');

    return this.prisma.sample.update({
      where: { id },
      data: {
        ...(dto.performedBy !== undefined
          ? { performedBy: dto.performedBy?.trim() || null }
          : {}),
        ...(dto.sampleDate !== undefined
          ? { sampleDate: dto.sampleDate ? new Date(dto.sampleDate) : null }
          : {}),
        ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}),
        ...(dto.decisionNote !== undefined
          ? { decisionNote: dto.decisionNote?.trim() || null }
          : {}),
        version: { increment: 1 },
      },
      include: { attachments: { include: { attachment: true } } },
    });
  }

  async deleteSample(id: string) {
    const existing = await this.prisma.sample.findFirst({
      where: { id, deletedAt: null },
      include: { order: { include: { steps: true } } },
    });
    if (!existing) throw new NotFoundException('Sample not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.sample.update({
        where: { id },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });

      const remaining = await tx.sample.findMany({
        where: { orderId: existing.orderId, deletedAt: null },
        select: { status: true },
      });

      const sampleStep = existing.order.steps.find(
        (s) => s.type === OrderStepType.SAMPLE,
      );
      if (sampleStep) {
        const hasApproved = remaining.some(
          (s) => s.status === SampleStatus.APPROVED,
        );
        const nextStatus = hasApproved
          ? OrderStepStatus.DONE
          : remaining.length > 0
            ? OrderStepStatus.IN_PROGRESS
            : OrderStepStatus.NOT_STARTED;

        if (sampleStep.status !== nextStatus) {
          await tx.orderStep.update({
            where: { id: sampleStep.id },
            data: {
              status: nextStatus,
              doneAt:
                nextStatus === OrderStepStatus.DONE ? sampleStep.doneAt : null,
              version: { increment: 1 },
            },
          });
        }
      }
    });

    return { deleted: true };
  }
}
