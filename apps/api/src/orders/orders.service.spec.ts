import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';

describe('OrdersService.update', () => {
  const findFirst = jest.fn();
  const update = jest.fn();
  const prisma = {
    order: { findFirst, update },
  } as unknown as PrismaService;
  const service = new OrdersService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('trims supplied fields and clears empty values', async () => {
    findFirst.mockResolvedValue({ id: 'order-id' });
    update.mockResolvedValue({ id: 'order-id' });

    await service.update('order-id', {
      title: '  Summer model  ',
      season: '   ',
      note: null,
    });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'order-id' },
        data: {
          title: 'Summer model',
          season: null,
          note: null,
          version: { increment: 1 },
        },
      }),
    );
  });

  it('rejects missing or deleted orders', async () => {
    findFirst.mockResolvedValue(null);

    await expect(
      service.update('order-id', { season: 'Winter' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(update).not.toHaveBeenCalled();
  });
});
