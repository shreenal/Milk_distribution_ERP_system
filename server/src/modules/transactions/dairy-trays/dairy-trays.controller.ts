import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Req,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { DairyTraysService } from './dairy-trays.service.js';
import { SaveDairyTrayEntriesDto } from './dto/save-dairy-tray-entries.dto.js';
import { RecalculateDairyTraysRangeDto } from './dto/recalculate-dairy-trays.dto.js';
import { StripUnknownDairyTrayFieldsInterceptor } from './strip-unknown-dairy-tray-fields.interceptor.js';

import { JwtAuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { Throttle } from '@nestjs/throttler';
import {
  THROTTLE,
  throttleOptions,
} from '../../../common/http/throttle.constants.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import type { AuthRequest } from '../../../common/auth/auth-request.js';

@Controller('dairy-trays')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DairyTraysController {
  constructor(private readonly dairyTraysService: DairyTraysService) {}

  // DT-11.1: administrative recalculation over a sale-date range.
  // DT-13: success is 200, as in the other modules.
  @Post('recalculate')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle(throttleOptions(THROTTLE.ADMIN_HEAVY))
  recalculateRange(@Body() dto: RecalculateDairyTraysRangeDto) {
    return this.dairyTraysService.requestRangeRecalculationService(
      dto.fromDate,
      dto.toDate,
    );
  }

  @Get(':paperId')
  @Roles('EMPLOYEE')
  getDairyTrayGrid(@Param('paperId', ParseIdPipe) paperId: number) {
    return this.dairyTraysService.getDairyTrayGrid(paperId);
  }

  @Post(':paperId/save')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  @UseInterceptors(StripUnknownDairyTrayFieldsInterceptor)
  saveDairyTrayEntries(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: SaveDairyTrayEntriesDto,
    @Req() req: AuthRequest,
  ) {
    return this.dairyTraysService.saveDairyTrayEntries(paperId, dto, {
      actorId: req.user.id,
    });
  }

  // DT-5.11: administrative reconciliation of inactive vehicles / tray types.
  // Same body and rules as the normal save, but only entries for an inactive
  // vehicle or tray type can be changed, and only an admin can call it.
  @Post(':paperId/reconcile-inactive')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle(throttleOptions(THROTTLE.ADMIN_HEAVY))
  @UseInterceptors(StripUnknownDairyTrayFieldsInterceptor)
  reconcileInactive(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: SaveDairyTrayEntriesDto,
    @Req() req: AuthRequest,
  ) {
    return this.dairyTraysService.saveDairyTrayEntries(paperId, dto, {
      reconcileInactive: true,
      actorId: req.user.id,
    });
  }
}
