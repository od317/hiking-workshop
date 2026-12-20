import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MaterialsAccessoryService } from './materials-accessory.service';

@Injectable()
export class MaterialsService extends MaterialsAccessoryService {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async syncAllOrderQuantities(orderId: string, userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const order = await tx.order.findFirst({
          where: { id: orderId, deletedAt: null },
          select: { id: true },
        });
        if (!order) throw new NotFoundException('الطلب غير موجود');

        await this.lockOrder(tx, orderId);

        await this.recalculateOrderAccessories(tx, orderId);
        await this.syncOrderLinesFromFabrics(tx, orderId, userId);

        return { synced: true };
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }
}
