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

import { DistributorTransferService } from './distributor-transfer.service.js';

import { JwtAuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { GenerateTransferDto } from './dto/generate-transfer.dto.js';
import { Throttle } from '@nestjs/throttler';
import {
  THROTTLE,
  throttleOptions,
} from '../../../common/http/throttle.constants.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import type { AuthRequest } from '../../../common/auth/auth-request.js';

@Controller('distributor-transfer')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DistributorTransferController {
  constructor(
    private readonly distributorTransferService: DistributorTransferService,
  ) {}

  @Get(':paperId')
  @Roles('EMPLOYEE')
  getTransferSummary(
    @Param('paperId', ParseIdPipe)
    paperId: number,
  ) {
    return this.distributorTransferService.getTransferSummary(paperId);
  }

  @Post(':paperId/generate')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  generateTransfer(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: GenerateTransferDto,
    @Req() req: AuthRequest,
  ) {
    return this.distributorTransferService.generateTransfer(paperId, {
      expectedUpdatedAt: dto.expectedUpdatedAt,
      actorId: req.user.id,
    });
  }
}
