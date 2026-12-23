import { Controller, Get, Query } from '@nestjs/common';
import { ReportQueryDto } from './dto/report-query.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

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
}
