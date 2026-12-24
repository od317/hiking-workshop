import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { UpdateBatchDto } from './dto/update-batch.dto';
import { WorkshopsService } from './workshops.service';
import { CreateWorkshopDto } from './dto/create-workshop.dto';
import { CreateBatchDto } from './dto/create-batch.dto';
import { ReceiveBatchDto } from './dto/receive-batch.dto';
import { CreateWorkshopPaymentDto } from './dto/create-payment.dto';
import { CreateWorkshopTransferDto } from './dto/create-transfer.dto';
import { CreateWorkshopCheckItemDto } from './dto/create-check-item.dto';

@Controller()
export class WorkshopsController {
  constructor(private readonly workshops: WorkshopsService) {}

  @Post('workshops')
  create(@Body() dto: CreateWorkshopDto, @Req() req: { user: { id: string } }) {
    return this.workshops.create(dto, req.user.id);
  }

  @Get('workshops')
  findAll(@Query('search') search?: string) {
    return this.workshops.findAll(search);
  }

  @Get('workshops/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.workshops.findOne(id);
  }

  @Post('orders/:orderId/workshop-batches')
  createBatch(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateBatchDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.workshops.createBatch(orderId, dto, req.user.id);
  }

  @Get('orders/:orderId/workshop-batches')
  listOrderBatches(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.workshops.listOrderBatches(orderId);
  }

  @Post('orders/:orderId/workshop-check-items')
  addCheckItem(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateWorkshopCheckItemDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.workshops.addLineCheckItem(orderId, dto, req.user.id);
  }

  @Delete('workshop-check-items/:itemId')
  deleteCheckItem(@Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.workshops.deleteLineCheckItem(itemId);
  }

  @Post('workshop-batches/:batchId/receive')
  receiveFromBatch(
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: ReceiveBatchDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.workshops.receiveFromBatch(batchId, dto, req.user.id);
  }

  @Post('workshops/:id/payments')
  recordPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateWorkshopPaymentDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.workshops.recordPayment(id, dto, req.user.id);
  }

  @Get('orders/:orderId/workshop-summary')
  getOrderSummary(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.workshops.getOrderWorkshopSummary(orderId);
  }

  @Post('orders/:orderId/workshop-transfers')
  createTransfer(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateWorkshopTransferDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.workshops.createTransfer(orderId, dto, req.user.id);
  }
  @Patch('workshop-batches/:batchId')
  updateBatch(
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: UpdateBatchDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.workshops.updateBatch(batchId, dto, req.user.id);
  }

  @Delete('workshop-batches/:batchId')
  deleteBatch(@Param('batchId', ParseUUIDPipe) batchId: string) {
    return this.workshops.deleteBatch(batchId);
  }
}
