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
import { MaterialKind } from '@prisma/client';
import { MaterialsService } from './materials.service';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { CreateMovementDto } from './dto/create-movement.dto';
import { AddOrderMaterialDto } from './dto/add-order-material.dto';
import { UpdateOrderMaterialDto } from './dto/update-order-material.dto';
import { UpdateBreakdownLinkDto } from './dto/update-breakdown-link.dto';
import { UpdateColorImageDto } from './dto/update-color-image.dto';
import { CreateAccessoryPrepDto } from './dto/create-accessory-prep.dto';
import { CreateMaterialAdjustmentDto } from './dto/create-adjustment.dto';
import { RecordAccessoryReadyDto } from './dto/record-accessory-ready.dto';
import { CreateAccessoryPrepBatchDto } from './dto/create-accessory-prep-batch.dto';
import { ReceiveAccessoryPrepBatchDto } from './dto/receive-accessory-prep-batch.dto';
import { SetAccessoryPrepStatusDto } from './dto/set-accessory-prep-status.dto';

@Controller()
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Post('materials')
  create(@Body() dto: CreateMaterialDto, @Req() req: { user: { id: string } }) {
    return this.materials.create(dto, req.user.id);
  }

  @Get('materials')
  findAll(
    @Query('kind') kind?: MaterialKind,
    @Query('search') search?: string,
  ) {
    return this.materials.findAll({ kind, search });
  }

  @Get('materials/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.materials.findOne(id);
  }

  @Patch('materials/:id')
  updateMaterial(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMaterialDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.update(id, dto, req.user.id);
  }

  @Delete('materials/:id')
  deleteMaterial(@Param('id', ParseUUIDPipe) id: string) {
    return this.materials.remove(id);
  }

  @Post('materials/:id/movements')
  recordMovement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMovementDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.recordMovement(id, dto, req.user.id);
  }

  @Post('orders/:orderId/materials')
  addOrderMaterial(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: AddOrderMaterialDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.addOrderMaterial(orderId, dto, req.user.id);
  }

  @Post('orders/:orderId/materials/sync-quantities')
  syncQuantities(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.syncAllOrderQuantities(orderId, req.user.id);
  }

  @Get('orders/:orderId/materials')
  listOrderMaterials(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Query('kind') kind?: MaterialKind,
  ) {
    return this.materials.listOrderMaterials(orderId, kind);
  }

  @Get('materials/:id/activity')
  getActivity(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('variantId', new ParseUUIDPipe({ optional: true }))
    variantId?: string,
  ) {
    return this.materials.getActivity(id, variantId);
  }

  @Patch('orders/:orderId/materials/:id')
  updateOrderMaterial(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderMaterialDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.updateOrderMaterial(orderId, id, dto, req.user.id);
  }

  @Delete('orders/:orderId/materials/:id')
  deleteOrderMaterial(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.deleteOrderMaterial(orderId, id, req.user.id);
  }

  @Patch('orders/:orderId/materials/breakdowns/:breakdownId')
  updateBreakdownLink(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('breakdownId', ParseUUIDPipe) breakdownId: string,
    @Body() dto: UpdateBreakdownLinkDto,
  ) {
    return this.materials.updateBreakdownLink(orderId, breakdownId, dto);
  }

  @Patch('orders/:orderId/materials/:id/color-image')
  updateColorImage(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateColorImageDto,
  ) {
    return this.materials.updateColorImage(orderId, id, dto);
  }

  @Post('accessory-prep')
  createAccessoryPrep(
    @Body() dto: CreateAccessoryPrepDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.createAccessoryPrep(dto, req.user.id);
  }

  @Post('materials/:id/variants/:variantId/adjustments')
  createAdjustment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: CreateMaterialAdjustmentDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.createAdjustment(id, variantId, dto, req.user.id);
  }

  @Get('orders/:orderId/accessory-prep')
  getOrderAccessoryPrep(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.materials.getOrderAccessoryPrep(orderId);
  }

  @Post('orders/:orderId/accessory-prep/ready')
  recordAccessoryReady(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RecordAccessoryReadyDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.recordAccessoryReady(orderId, dto, req.user.id);
  }

  @Post('orders/:orderId/accessory-prep/batches')
  createAccessoryPrepBatch(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateAccessoryPrepBatchDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.createAccessoryPrepBatch(orderId, dto, req.user.id);
  }

  @Post('accessory-prep-batches/:batchId/receive')
  receiveAccessoryPrepBatch(
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: ReceiveAccessoryPrepBatchDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.receiveAccessoryPrepBatch(batchId, dto, req.user.id);
  }

  @Post('orders/:orderId/accessory-prep/set-status')
  setAccessoryPrepStatus(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SetAccessoryPrepStatusDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.materials.setAccessoryPrepStatus(orderId, dto, req.user.id);
  }
}
