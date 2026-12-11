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
import type { Request } from 'express';

import { CashSettlementService } from './cash-settlement.service.js';

import { SaveRouteExpensesDto } from './dto/save-route-expense.dto.js';
import { SaveRouteDenominationsDto } from './dto/save-route-denominations.dto.js';

import { SaveDirectCollectionsDto } from './dto/save-direct-collections.dto.js';

import { SaveBankDepositsDto } from './dto/save-bank-deposit.dto.js';

import { JwtAuthGuard } from '../auth/auth.guard.js';

import { RolesGuard } from '../auth/roles.guard.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import { Roles } from '../auth/roles.decorator.js';
import { Throttle } from '@nestjs/throttler';
type AuthRequest = Request & { user: { id: number } };
@Controller('cash-settlement')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CashSettlementController {
  constructor(private readonly cashSettlementService: CashSettlementService) {}

  @Get(':paperId')
  @Roles('EMPLOYEE')
  async getCashSettlement(
    @Param('paperId', ParseIdPipe)
    paperId: number,
  ) {
    return this.cashSettlementService.getCashSettlementService(paperId);
  }

  @Post(':paperId/route-expenses')
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(200) // CS-11.2: saves answer 200, as Orders and Collections
  async saveRouteExpenses(
    @Param('paperId', ParseIdPipe)
    paperId: number,

    @Body()
    dto: SaveRouteExpensesDto,
    @Req() req: AuthRequest,
  ) {
    return this.cashSettlementService.saveRouteExpensesService(
      paperId,
      dto,
      req.user.id,
    );
  }

  @Post(':paperId/route-denominations')
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(200) // CS-11.2: saves answer 200, as Orders and Collections
  async saveRouteDenominations(
    @Param('paperId', ParseIdPipe)
    paperId: number,

    @Body()
    dto: SaveRouteDenominationsDto,
    @Req() req: AuthRequest,
  ) {
    return this.cashSettlementService.saveRouteDenominationsService(
      paperId,
      dto,
      req.user.id,
    );
  }

  @Post(':paperId/direct-collections')
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(200) // CS-11.2: saves answer 200, as Orders and Collections
  async saveDirectCollections(
    @Param('paperId', ParseIdPipe)
    paperId: number,

    @Body()
    dto: SaveDirectCollectionsDto,
    @Req() req: AuthRequest,
  ) {
    return this.cashSettlementService.saveDirectCollectionsService(
      paperId,
      dto,
      req.user.id,
    );
  }

  @Post(':paperId/bank-deposits')
  @Roles('EMPLOYEE')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(200) // CS-11.2: saves answer 200, as Orders and Collections
  async saveBankDeposits(
    @Param('paperId', ParseIdPipe)
    paperId: number,

    @Body()
    dto: SaveBankDepositsDto,
    @Req() req: AuthRequest,
  ) {
    return this.cashSettlementService.saveBankDepositsService(
      paperId,
      dto,
      req.user.id,
    );
  }
}
