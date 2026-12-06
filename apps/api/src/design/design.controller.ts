import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';

import { UpdatePatternDto } from './dto/update-pattern.dto';
import { DesignService } from './design.service';
import { CreatePatternDto } from './dto/create-pattern.dto';
import { CreateSampleDto } from './dto/create-sample.dto';
import { DecideSampleDto } from './dto/decide-sample.dto';
import { UpdateSampleDto } from './dto/update-sample.dto';

@Controller()
export class DesignController {
  constructor(private readonly design: DesignService) {}

  @Post('orders/:orderId/patterns')
  createPattern(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreatePatternDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.design.createPattern(orderId, dto, req.user.id);
  }

  @Get('orders/:orderId/patterns')
  listPatterns(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.design.listPatterns(orderId);
  }

  @Post('orders/:orderId/samples')
  createSample(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateSampleDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.design.createSample(orderId, dto, req.user.id);
  }

  @Get('orders/:orderId/samples')
  listSamples(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.design.listSamples(orderId);
  }

  @Post('samples/:id/decision')
  decideSample(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideSampleDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.design.decideSample(id, dto, req.user.id);
  }

  @Patch('patterns/:id')
  updatePattern(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePatternDto,
  ) {
    return this.design.updatePattern(id, dto);
  }

  @Delete('patterns/:id')
  deletePattern(@Param('id', ParseUUIDPipe) id: string) {
    return this.design.deletePattern(id);
  }

  @Patch('samples/:id')
  updateSample(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSampleDto,
  ) {
    return this.design.updateSample(id, dto);
  }

  @Delete('samples/:id')
  deleteSample(@Param('id', ParseUUIDPipe) id: string) {
    return this.design.deleteSample(id);
  }

  @Get('patterns/:patternId/attachments/:attachmentId/download')
  async downloadPatternFile(
    @Param('patternId', ParseUUIDPipe) patternId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.design.getPatternAttachmentDownload(
      patternId,
      attachmentId,
    );
    res.set({
      'Content-Type': file.mimeType,
      'Content-Disposition': `attachment; filename="${encodeURIComponent(file.fileName)}"`,
    });
    return new StreamableFile(file.stream);
  }
}
