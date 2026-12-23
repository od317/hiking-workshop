import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGeneralNoteDto } from './dto/create-general-note.dto';

const NOTE_SELECT = {
  id: true,
  content: true,
  createdAt: true,
  updatedAt: true,
  createdBy: {
    select: {
      id: true,
      fullName: true,
    },
  },
} as const;

@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.generalNote.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: NOTE_SELECT,
    });
  }

  async create(dto: CreateGeneralNoteDto, userId: string) {
    const content = dto.content.trim();
    if (!content) {
      throw new BadRequestException('يرجى كتابة نص الملاحظة');
    }

    return this.prisma.generalNote.create({
      data: {
        content,
        createdById: userId,
      },
      select: NOTE_SELECT,
    });
  }

  async update(id: string, dto: CreateGeneralNoteDto) {
    const content = dto.content.trim();
    if (!content) {
      throw new BadRequestException('يرجى كتابة نص الملاحظة');
    }

    const existing = await this.prisma.generalNote.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('الملاحظة غير موجودة');

    return this.prisma.generalNote.update({
      where: { id },
      data: { content },
      select: NOTE_SELECT,
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.generalNote.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('الملاحظة غير موجودة');

    await this.prisma.generalNote.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true };
  }
}
