import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { OrderStepType } from '@prisma/client';
import { DeliveryService } from './delivery.service';
import { RecordStageDto } from './dto/record-stage.dto';
import { RecordQualityCheckDto } from './dto/record-qc.dto';
import { CreateDeliveryDto } from './dto/create-delivery.dto';
import { CreateReturnDto } from './dto/create-return.dto';

@Controller('orders/:orderId')
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Post('ironing')
  recordIroning(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RecordStageDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.delivery.recordStage(
      orderId,
      OrderStepType.IRONING,
      dto,
      req.user.id,
    );
  }

  @Post('packaging')
  recordPackaging(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RecordStageDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.delivery.recordStage(orderId, 'PACKAGING', dto, req.user.id);
  }

  @Post('accessory-fitting')
  recordAccessoryFitting(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RecordStageDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.delivery.recordStage(
      orderId,
      OrderStepType.ACCESSORY_FITTING,
      dto,
      req.user.id,
    );
  }

  @Post('quality-checks')
  recordQualityCheck(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RecordQualityCheckDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.delivery.recordQualityCheck(orderId, dto, req.user.id);
  }

  @Post('deliveries')
  createDelivery(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateDeliveryDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.delivery.createDelivery(orderId, dto, req.user.id);
  }

  @Post('returns')
  createReturn(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateReturnDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.delivery.createReturn(orderId, dto, req.user.id);
  }

  @Get('fulfillment')
  getFulfillmentSummary(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.delivery.getFulfillmentSummary(orderId);
  }
}
