import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Body,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ClientTraysService } from './client-trays.service.js';

import { JwtAuthGuard } from '../auth/auth.guard.js';

import { RolesGuard } from '../auth/roles.guard.js';

import { Roles } from '../auth/roles.decorator.js';
import { SaveTrayEntriesRequestDto } from './dto/save-trays-entries.dto.js';
import { Throttle } from '@nestjs/throttler';
import {
  THROTTLE,
  throttleOptions,
} from '../../../common/http/throttle.constants.js';
import { RecalculateClientTraysRangeDto } from './dto/recalculate-client-trays.dto.js';
import { StripUnknownTrayFieldsInterceptor } from './strip-unknown-tray-fields.interceptor.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import { Req } from '@nestjs/common';
import type { AuthRequest } from '../../../common/auth/auth-request.js';

@Controller('client-trays')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClientTraysController {
  constructor(private readonly clienttraysService: ClientTraysService) {}

  @Get('sheet/:sheetId')
  @Roles('EMPLOYEE')
  async getTraySheet(
    @Param('sheetId', ParseIdPipe)
    sheetId: number,
  ) {
    return this.clienttraysService.getTraySheetService(sheetId);
  }

  @Post('sheet/:sheetId/save')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  @UseInterceptors(StripUnknownTrayFieldsInterceptor)
  async saveTrayEntries(
    @Param('sheetId', ParseIdPipe)
    sheetId: number,

    @Body() dto: SaveTrayEntriesRequestDto,
    @Req() req: AuthRequest,
  ) {
    return this.clienttraysService.saveTrayEntriesService(
      sheetId,
      dto.entries,
      dto.expectedUpdatedAt,
      { actorId: req.user.id },
    );
  }

  // CT-15.5: administrative reconciliation of inactive tray types. Same body
  // and rules as the normal save, but only inactive tray types can be
  // changed, and only an admin can call it.
  @Post('sheet/:sheetId/reconcile-inactive')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle(throttleOptions(THROTTLE.ADMIN_HEAVY))
  @UseInterceptors(StripUnknownTrayFieldsInterceptor)
  async reconcileInactiveTrayTypes(
    @Param('sheetId', ParseIdPipe)
    sheetId: number,

    @Body() dto: SaveTrayEntriesRequestDto,
    @Req() req: AuthRequest,
  ) {
    return this.clienttraysService.saveTrayEntriesService(
      sheetId,
      dto.entries,
      dto.expectedUpdatedAt,
      { reconcileInactive: true, actorId: req.user.id },
    );
  }

  // Decision 26: administrative recalculation over a sale-date range.
  @Post('recalculate')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle(throttleOptions(THROTTLE.ADMIN_HEAVY))
  async recalculateRange(@Body() dto: RecalculateClientTraysRangeDto) {
    return this.clienttraysService.requestRangeRecalculationService(
      dto.fromDate,
      dto.toDate,
    );
  }
}
