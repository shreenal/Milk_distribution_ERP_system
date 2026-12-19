import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { DayReportService } from './day-report.service.js';
import { DayReportQueryDto } from './dto/day-report-query.dto.js';

import { JwtAuthGuard } from '../../transactions/auth/auth.guard.js';
import { RolesGuard } from '../../transactions/auth/roles.guard.js';
import { Roles } from '../../transactions/auth/roles.decorator.js';
import { parseStrictDate } from '../../transactions/paper/paper-date.util.js';

@Controller('reports/day-report')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DayReportController {
  constructor(private readonly dayReportService: DayReportService) {}

  @Get()
  @Roles('EMPLOYEE')
  async generateDayReport(
    @Query() query: DayReportQueryDto,
    @Req() req: { user: { role: string } },
  ) {
    const date = parseStrictDate(query.date);
    if (!date) throw new BadRequestException('Invalid date format');
    return this.dayReportService.getDayReport(date, req.user.role);
  }
}
