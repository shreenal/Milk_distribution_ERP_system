import {
  Post,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PaperService } from './paper.service.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { GeneratePaperDto } from './dto/generate-paper.dto.js';
import { ReopenPaperDto } from './dto/reopen-paper.dto.js';
import { PaperReasonDto } from './dto/paper-reason.dto.js';
import { SetSheetsNoOperationDto } from './dto/set-sheets-no-operation.dto.js';
import { PaperListQueryDto } from './dto/paper-list-query.dto.js';
import {
  GlobalAuditQueryDto,
  PaperAuditQueryDto,
} from './dto/paper-audit-query.dto.js';
import { PropagationProblemsQueryDto } from './dto/propagation-problems-query.dto.js';
import { PaperStuckQueryDto } from './dto/paper-stuck-query.dto.js';
import { ExpectedStatusDto } from './dto/expected-status.dto.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import { RawParam } from '../../../common/decorators/raw-request-param.decorator.js';

type AuthRequest = Request & {
  user: { id: number; username: string; role: string };
};

// PA-12: every Paper POST and PUT answers 200.
@Controller('papers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaperController {
  constructor(private readonly paperService: PaperService) {}

  // PA-4: no body = the ordering paper. `date` earlier than that = backfill
  // (ADMIN + reason, PA-4.8). The role is read from the JWT, never the body.
  @Post()
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async generatePaper(
    @Body()
    dto: GeneratePaperDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.generatePaperService(dto, req.user);
  }

  // PA-5.6: ids are read RAW (see raw-request-param.decorator.ts). Paging and
  // filters are strings in a query DTO (PA-5.4, PA-5.7). Every fixed path
  // below is declared before ':paperId'.
  // PA-5.1: replaces GET /papers/today.
  @Get('current')
  @Roles('EMPLOYEE')
  async getCurrentPapers(@Req() req: AuthRequest) {
    return this.paperService.getCurrentPapersService(req.user);
  }

  // Admin view of every propagation that failed or is stuck, across papers.
  // PA-10.3 / PA-10.12: paged with `limit` and `afterId` (oldest first).
  @Get('propagation/problems')
  @Roles('ADMIN')
  async listPropagationProblems(@Query() query: PropagationProblemsQueryDto) {
    return this.paperService.listPropagationProblemsService(query);
  }

  // PA-10.13
  @Get('propagation/problems/export')
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="propagation-problems.csv"',
  )
  async exportPropagationProblems(@Query() query: PropagationProblemsQueryDto) {
    return this.paperService.exportPropagationProblemsCsvService(query);
  }

  // PA-5.11
  @Get('stuck')
  @Roles('EMPLOYEE')
  async getStuckPapers(@Query() query: PaperStuckQueryDto) {
    return this.paperService.getStuckPapersService(query);
  }

  // PA-21
  @Get('voided')
  @Roles('ADMIN')
  async listVoidedPapers() {
    return this.paperService.listVoidedPapersService();
  }

  // PA-20.8
  @Get('audit')
  @Roles('ADMIN')
  async getGlobalAuditLog(@Query() query: GlobalAuditQueryDto) {
    return this.paperService.getAuditLogService(null, query);
  }

  // PA-20.9
  @Get('audit/export')
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="paper-audit.csv"')
  async exportGlobalAuditLog(@Query() query: GlobalAuditQueryDto) {
    return this.paperService.exportAuditCsvService(null, query);
  }

  // PA-5.2: replaces GET /papers?date=
  @Get('by-date/:date')
  @Roles('EMPLOYEE')
  async getPaperByDate(@Param('date') date: string, @Req() req: AuthRequest) {
    return this.paperService.getPaperByDateService(date, req.user);
  }

  // PA-5.3: list only.
  @Get()
  @Roles('EMPLOYEE')
  async getPapers(@Query() query: PaperListQueryDto) {
    return this.paperService.getPapersService(query);
  }

  @Get(':paperId')
  @Roles('EMPLOYEE')
  async getPaperById(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.getPaperByIdService(paperId, req.user);
  }

  @Get(':paperId/propagation')
  @Roles('EMPLOYEE')
  async getPropagationStatus(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.getPropagationStatusService(paperId, req.user);
  }

  // PA-19: "would the next action pass?" Nothing is changed.
  @Get(':paperId/readiness')
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async getReadiness(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
  ) {
    return this.paperService.getReadinessService(paperId);
  }

  // PA-5.9: per-route progress. Read-only.
  @Get(':paperId/progress')
  @Roles('EMPLOYEE')
  async getProgress(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
  ) {
    return this.paperService.getProgressService(paperId);
  }

  // PA-20
  @Get(':paperId/audit')
  @Roles('ADMIN')
  async getAuditLog(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Query() query: PaperAuditQueryDto,
  ) {
    return this.paperService.getAuditLogService(paperId, query);
  }

  // PA-20.9
  @Get(':paperId/audit/export')
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="paper-audit.csv"')
  async exportAuditLog(
    @RawParam('paperId', ParseIdPipe) paperId: number,
    @Query() query: PaperAuditQueryDto,
  ) {
    return this.paperService.exportAuditCsvService(paperId, query);
  }

  @Post(':paperId/propagation/retry')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async retryPropagation(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.retryFailedPropagationService(paperId, req.user);
  }

  // PA-10.6
  @Post(':paperId/propagation/dismiss')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async dismissPropagation(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Body()
    dto: PaperReasonDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.dismissFailedPropagationService(
      paperId,
      dto.reason,
      req.user,
    );
  }

  // PA-10.11: one row (a problem row of GET /papers/propagation/problems).
  @Post('propagation/:outboxId/retry')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async retryPropagationRow(
    @RawParam('outboxId', ParseIdPipe) outboxId: number,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.retryPropagationRowService(outboxId, req.user);
  }

  @Post('propagation/:outboxId/dismiss')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async dismissPropagationRow(
    @RawParam('outboxId', ParseIdPipe) outboxId: number,
    @Body() dto: PaperReasonDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.dismissPropagationRowService(
      outboxId,
      dto.reason,
      req.user,
    );
  }

  // PA-17
  @Put(':paperId/sheets/no-operation')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async setSheetsNoOperation(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Body()
    dto: SetSheetsNoOperationDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.setSheetsNoOperationService(
      paperId,
      dto,
      req.user,
    );
  }

  // PA-4.11
  @Post(':paperId/sheets/sync')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async syncSheets(
    @RawParam('paperId', ParseIdPipe) paperId: number,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.syncSheetsService(paperId, req.user);
  }

  @Post(':paperId/submit-night')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async submitNightEntry(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.submitNightEntryService(paperId, req.user);
  }

  @Post(':paperId/submit-morning')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async submitMorningEntry(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.submitMorningEntryService(paperId, req.user);
  }

  @Post(':paperId/finalize')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async finalizePaper(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Body() dto: ExpectedStatusDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.finalizePaperService(
      paperId,
      req.user,
      dto.expectedStatus,
    );
  }

  @Post(':paperId/reopen')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async reopenPaper(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,

    @Body()
    dto: ReopenPaperDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.reopenPaperService(
      paperId,
      dto.reason,
      req.user,
      dto.expectedStatus,
    );
  }

  // PA-18
  @Post(':paperId/revert-morning')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async revertMorning(
    @RawParam('paperId', ParseIdPipe)
    paperId: number,
    @Body()
    dto: PaperReasonDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.revertMorningSubmitService(
      paperId,
      dto.reason,
      req.user,
    );
  }

  // PA-21
  @Post(':paperId/void')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async voidPaper(
    @RawParam('paperId', ParseIdPipe) paperId: number,
    @Body() dto: PaperReasonDto,
    @Req() req: AuthRequest,
  ) {
    return this.paperService.voidPaperService(paperId, dto.reason, req.user);
  }
}
