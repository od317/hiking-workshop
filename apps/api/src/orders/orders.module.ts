import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrderPdfService } from './order-pdf.service';
import { StepPdfService } from './step-pdf.service';
import { StepBackfillService } from './step-backfill.service';

@Module({
  imports: [PrismaModule],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrderPdfService,
    StepPdfService,
    StepBackfillService,
  ],
  exports: [OrdersService],
})
export class OrdersModule {}
