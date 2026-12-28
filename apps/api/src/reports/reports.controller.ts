import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ReportQueryDto } from './dto/report-query.dto';
import { ReportPdfService } from './report-pdf.service';
import type { GenerateReportPdfInput } from './report-pdf.service';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly reportPdf: ReportPdfService,
  ) {}

  @Get('overview')
  getOverview(@Query() query: ReportQueryDto) {
    return this.reports.getOverview(query);
  }

  @Get('fabrics')
  getFabrics(@Query() query: ReportQueryDto) {
    return this.reports.getFabricsReport(query);
  }

  @Get('workshops')
  getWorkshops(@Query() query: ReportQueryDto) {
    return this.reports.getWorkshopsReport(query);
  }

  @Post('pdf')
  async exportPdf(@Body() body: GenerateReportPdfInput, @Res() res: Response) {
    const { buffer, fileBaseName } =
      await this.reportPdf.generateReportPdf(body);
    const encoded = encodeURIComponent(`${fileBaseName}.pdf`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="report.pdf"; filename*=UTF-8''${encoded}`,
    );
    res.setHeader('Content-Length', String(buffer.length));
    res.end(buffer);
  }
}
