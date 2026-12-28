import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import type { Prisma } from '@prisma/client';
import type { AuthedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { formatActivity } from './activity-formatter';

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

function shouldSkipPath(path: string): boolean {
  const clean = path.split('?')[0].toLowerCase();
  return (
    clean.startsWith('/auth') ||
    clean.startsWith('/health') ||
    clean.endsWith('/pdf') ||
    clean.endsWith('/preview')
  );
}

@Injectable()
export class ActivityLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ActivityLogInterceptor.name);

  constructor(private readonly prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const method = req.method?.toUpperCase() ?? '';
    const rawPath = req.originalUrl || req.url || '';

    if (!MUTATING_METHODS.has(method) || shouldSkipPath(rawPath)) {
      return next.handle();
    }

    const userId = req.user?.id;
    if (!userId) return next.handle();

    const bodySnapshot = req.body;

    return next.handle().pipe(
      tap((responseBody) => {
        const formatted = formatActivity(
          method,
          rawPath,
          bodySnapshot,
          responseBody,
        );

        void this.prisma.activityLog
          .create({
            data: {
              userId,
              action: formatted.action,
              method,
              path: rawPath.split('?')[0].slice(0, 255),
              entityType: formatted.entityType,
              entityId: formatted.entityId,
              summary: formatted.summary,
              meta: (formatted.meta ?? undefined) as
                Prisma.InputJsonValue | undefined,
            },
          })
          .catch((err) => {
            this.logger.warn(
              `Failed to persist activity log: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
      }),
    );
  }
}
