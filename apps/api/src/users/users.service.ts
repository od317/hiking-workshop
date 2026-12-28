import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityQueryDto } from './dto/activity-query.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const USER_PUBLIC_SELECT = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

function parseDateBound(
  raw: string | undefined,
  endOfDay: boolean,
): Date | null {
  if (!raw?.trim()) return null;
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    return endOfDay
      ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999)
      : new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  if (endOfDay) d.setHours(23, 59, 59, 999);
  else d.setHours(0, 0, 0, 0);
  return d;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters?: { search?: string; role?: string }) {
    const search = filters?.search?.trim();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const users = await this.prisma.user.findMany({
      where: {
        ...(filters?.role ? { role: filters.role } : {}),
        ...(search
          ? {
              OR: [
                { username: { contains: search, mode: 'insensitive' } },
                { fullName: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: USER_PUBLIC_SELECT,
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });

    if (users.length === 0) return [];
    const userIds = users.map((u) => u.id);

    const [totalGrouped, todayGrouped] = await Promise.all([
      this.prisma.activityLog.groupBy({
        by: ['userId'],
        where: { userId: { in: userIds } },
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      this.prisma.activityLog.groupBy({
        by: ['userId'],
        where: {
          userId: { in: userIds },
          createdAt: { gte: startOfToday },
        },
        _count: { _all: true },
      }),
    ]);

    const totalMap = new Map(
      totalGrouped.map((g) => [
        g.userId,
        { count: g._count._all, lastAt: g._max.createdAt },
      ]),
    );
    const todayMap = new Map(
      todayGrouped.map((g) => [g.userId, g._count._all]),
    );

    return users.map((u) => {
      const tot = totalMap.get(u.id);
      return {
        ...u,
        totalActivities: tot?.count ?? 0,
        todayActivities: todayMap.get(u.id) ?? 0,
        lastActivityAt: tot?.lastAt ?? null,
      };
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!user) throw new NotFoundException('الموظف غير موجود');

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [totalActivities, todayActivities, byEntity, lastRow] =
      await Promise.all([
        this.prisma.activityLog.count({ where: { userId: id } }),
        this.prisma.activityLog.count({
          where: { userId: id, createdAt: { gte: startOfToday } },
        }),
        this.prisma.activityLog.groupBy({
          by: ['entityType'],
          where: { userId: id },
          _count: { _all: true },
        }),
        this.prisma.activityLog.findFirst({
          where: { userId: id },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
      ]);

    return {
      ...user,
      totalActivities,
      todayActivities,
      lastActivityAt: lastRow?.createdAt ?? null,
      breakdown: byEntity
        .map((g) => ({ entityType: g.entityType, count: g._count._all }))
        .sort((a, b) => b.count - a.count),
    };
  }

  async create(dto: CreateUserDto) {
    const username = dto.username.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('اسم المستخدم مستخدم مسبقاً');
    }

    const passwordHash = await argon2.hash(dto.password);
    return this.prisma.user.create({
      data: {
        username,
        passwordHash,
        fullName: dto.fullName.trim(),
        role: dto.role ?? 'employee',
        isActive: dto.isActive ?? true,
      },
      select: USER_PUBLIC_SELECT,
    });
  }

  async update(id: string, dto: UpdateUserDto, actorId: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('الموظف غير موجود');

    if (id === actorId) {
      if (dto.isActive === false) {
        throw new BadRequestException('لا يمكنك إيقاف حسابك الخاص');
      }
      if (dto.role && dto.role !== 'admin') {
        throw new BadRequestException(
          'لا يمكنك سحب صلاحية المدير من حسابك الخاص',
        );
      }
    }

    let username: string | undefined;
    if (dto.username !== undefined) {
      username = dto.username.trim().toLowerCase();
      if (username !== existing.username) {
        const conflict = await this.prisma.user.findUnique({
          where: { username },
          select: { id: true },
        });
        if (conflict) {
          throw new ConflictException('اسم المستخدم مستخدم مسبقاً');
        }
      }
    }

    const passwordHash = dto.password
      ? await argon2.hash(dto.password)
      : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(username !== undefined ? { username } : {}),
          ...(dto.fullName !== undefined
            ? { fullName: dto.fullName.trim() }
            : {}),
          ...(dto.role !== undefined ? { role: dto.role } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(passwordHash ? { passwordHash } : {}),
          version: { increment: 1 },
        },
        select: USER_PUBLIC_SELECT,
      });

      // Kick active sessions if deactivated or password changed
      if (dto.isActive === false || passwordHash) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return user;
    });

    return updated;
  }

  async remove(id: string, actorId: string) {
    if (id === actorId) {
      throw new BadRequestException('لا يمكنك حذف حسابك الخاص');
    }

    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true },
    });
    if (!existing) throw new NotFoundException('الموظف غير موجود');

    try {
      await this.prisma.user.delete({ where: { id } });
      return { deleted: true, deactivated: false, id };
    } catch (err) {
      // User already created orders/records -> safely deactivate instead of failing FK constraints
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2003'
      ) {
        await this.prisma.$transaction([
          this.prisma.user.update({
            where: { id },
            data: { isActive: false, version: { increment: 1 } },
          }),
          this.prisma.refreshToken.updateMany({
            where: { userId: id, revokedAt: null },
            data: { revokedAt: new Date() },
          }),
        ]);
        return {
          deleted: false,
          deactivated: true,
          id,
          message: 'تم إيقاف الحساب بدلاً من حذفه لوجود سجلات مرتبطة به',
        };
      }
      throw err;
    }
  }

  async getActivities(query: ActivityQueryDto, userId?: string) {
    const fromDate = parseDateBound(query.from, false);
    const toDate = parseDateBound(query.to, true);
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const search = query.search?.trim();

    const where: Prisma.ActivityLogWhereInput = {
      ...(userId ? { userId } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(fromDate || toDate
        ? {
            createdAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { summary: { contains: search, mode: 'insensitive' } },
              { path: { contains: search, mode: 'insensitive' } },
              { user: { fullName: { contains: search, mode: 'insensitive' } } },
              { user: { username: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        include: {
          user: {
            select: { id: true, username: true, fullName: true, role: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    return { items, total, limit, offset };
  }
}
