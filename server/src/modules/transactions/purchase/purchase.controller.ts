import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { PurchaseService } from './purchase.service.js';
import { PurchaseAdminService } from './services/purchase-admin.service.js';

import { JwtAuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { SavePurchaseDto } from './dto/purchase.dto.js';
import { RecalculatePurchaseRatesDto } from './dto/recalculate-purchase-rates.dto.js';
import { SignOffZeroAllocationDto } from './dto/sign-off-zero-allocation.dto.js';
import { Throttle } from '@nestjs/throttler';
import {
  THROTTLE,
  throttleOptions,
} from '../../../common/http/throttle.constants.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import type { AuthRequest } from '../../../common/auth/auth-request.js';

@Controller('purchases')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PurchaseController {
  constructor(
    private readonly purchaseService: PurchaseService,
    private readonly purchaseAdminService: PurchaseAdminService,
  ) {}

  @Get(':paperId')
  @Roles('EMPLOYEE')
  async getPurchases(@Param('paperId', ParseIdPipe) paperId: number) {
    return this.purchaseService.getPurchases(paperId);
  }

  // PD-71: success is 200, including a save that changed nothing.
  @Post(':paperId')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  savePurchases(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: SavePurchaseDto,
    @Req() req: AuthRequest,
  ) {
    return this.purchaseService.savePurchases(paperId, dto, req.user);
  }

  // PD-23: ADMIN-only, REOPENED papers only.
  @Post(':paperId/recalculate-rates')
  @HttpCode(200)
  @Roles('ADMIN')
  @Throttle(throttleOptions(THROTTLE.ADMIN_HEAVY))
  recalculateRates(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: RecalculatePurchaseRatesDto,
    @Req() req: AuthRequest,
  ) {
    return this.purchaseAdminService.recalculateRates(paperId, dto, req.user);
  }

  // PD-38
  @Post(':paperId/sign-off-zero-allocation')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  signOffZeroAllocation(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: SignOffZeroAllocationDto,
    @Req() req: AuthRequest,
  ) {
    return this.purchaseAdminService.signOffZeroAllocation(
      paperId,
      dto,
      req.user,
    );
  }
}
