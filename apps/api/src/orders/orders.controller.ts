import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { OrderStepType } from '@prisma/client';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { UpdateStepDto } from './dto/update-step.dto';
import { ReorderStepsDto } from './dto/reorder-steps.dto';
import { UpdateStepNoteDto } from './dto/update-step-note.dto';
import { OrderPdfService } from './order-pdf.service';
import { StepPdfService } from './step-pdf.service';
import { ExportStepPdfDto } from './dto/export-step-pdf.dto';
import { StepBackfillDto } from './dto/step-backfill.dto';
import { StepBackfillService } from './step-backfill.service';
import { AdminGuard } from '../auth/admin.guard';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly orderPdf: OrderPdfService,
    private readonly stepPdf: StepPdfService,
    private readonly stepBackfill: StepBackfillService,
  ) {}
  @Post()
  create(@Body() dto: CreateOrderDto, @Req() req: { user: { id: string } }) {
    return this.orders.create(dto, req.user.id);
  }

  @Get()
  findAll(
    @Query('customerId') customerId?: string,
    @Query('search') search?: string,
  ) {
    return this.orders.findAll({ customerId, search });
  }

  @Get('today')
  getTodayBoard() {
    return this.orders.getTodayBoard();
  }

  @Get('models')
  getModels(
    @Query('search') search?: string,
    @Query('season') season?: string,
    @Query('customerId') customerId?: string,
  ) {
    return this.orders.getModels({ search, season, customerId });
  }

  @Get('models/:id')
  getModelDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getModelDetail(id);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOrderDto) {
    return this.orders.update(id, dto);
  }

  @Patch(':id/steps/reorder')
  reorderSteps(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderStepsDto,
  ) {
    return this.orders.reorderSteps(id, dto);
  }

  @Patch(':id/steps/:stepType')
  updateStep(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stepType', new ParseEnumPipe(OrderStepType))
    stepType: OrderStepType,
    @Body() dto: UpdateStepDto,
  ) {
    return this.orders.updateStep(id, stepType, dto);
  }

  @Patch(':id/steps/:stepType/note')
  updateStepNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stepType', new ParseEnumPipe(OrderStepType))
    stepType: OrderStepType,
    @Body() dto: UpdateStepNoteDto,
  ) {
    return this.orders.updateStepNote(id, stepType, dto.note);
  }
  @Get(':orderId/pdf')
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'no-store')
  async downloadPdf(
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ): Promise<StreamableFile> {
    const { buffer, fileBaseName } =
      await this.orderPdf.generateOrderPdf(orderId);
    const asciiFallback =
      fileBaseName
        .replace(/[^\x20-\x7E]/g, '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '_') || 'order';
    const encodedUtf8 = encodeURIComponent(`${fileBaseName}.pdf`);

    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${asciiFallback}.pdf"; filename*=UTF-8''${encodedUtf8}`,
    });
  }

  @Get(':orderId/steps/:stepType/pdf-options')
  getStepPdfOptions(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('stepType', new ParseEnumPipe(OrderStepType))
    stepType: OrderStepType,
  ) {
    return this.stepPdf.getStepPdfOptions(orderId, stepType);
  }

  @Post(':orderId/steps/:stepType/pdf')
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'no-store')
  async downloadStepPdf(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('stepType', new ParseEnumPipe(OrderStepType))
    stepType: OrderStepType,
    @Body() dto: ExportStepPdfDto,
  ): Promise<StreamableFile> {
    const { buffer, fileBaseName } = await this.stepPdf.generateStepPdf(
      orderId,
      stepType,
      dto,
    );
    const asciiFallback =
      fileBaseName
        .replace(/[^\x20-\x7E]/g, '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '_') || 'step';
    const encodedUtf8 = encodeURIComponent(`${fileBaseName}.pdf`);

    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${asciiFallback}.pdf"; filename*=UTF-8''${encodedUtf8}`,
    });
  }
  @Post(':orderId/backfill/preview')
  previewStepBackfill(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: StepBackfillDto,
  ) {
    return this.stepBackfill.preview(orderId, dto);
  }

  @Post(':orderId/backfill/commit')
  commitStepBackfill(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: StepBackfillDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.stepBackfill.commit(orderId, dto, req.user.id);
  }

  @Delete(':orderId/backfill/:backfillGroupId')
  undoStepBackfill(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('backfillGroupId', ParseUUIDPipe) backfillGroupId: string,
  ) {
    return this.stepBackfill.undo(orderId, backfillGroupId);
  }
  @UseGuards(AdminGuard)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.remove(id);
  }
}
