import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { VehicleAllocationService } from './vehicle-allocation.service.js';
import { SaveVehicleAllocationDto } from './dto/save-vehicle-allocation.dto.js';
import { ReconcileVehicleAllocationDto } from './dto/reconcile-vehicle-allocation.dto.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { DeliverySession } from '../../../generated/prisma/client.js';
import { Throttle } from '@nestjs/throttler';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import {
  THROTTLE,
  throttleOptions,
} from '../../../common/http/throttle.constants.js';
import type { AuthRequest } from '../../../common/auth/auth-request.js';
// VA-1: no endpoint has an admin-only branch. ADMIN passes the EMPLOYEE role
// through the hierarchy and is subject to exactly the same rules.
@Controller('vehicle-allocations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VehicleAllocationController {
  constructor(
    private readonly vehicleAllocationService: VehicleAllocationService,
  ) {}

  @Get(':paperId/vehicle-allocations')
  @Roles('EMPLOYEE')
  async getVehicleAllocations(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Query('session', new ParseEnumPipe(DeliverySession))
    session: DeliverySession,
  ) {
    return this.vehicleAllocationService.getVehicleAllocations(
      paperId,
      session,
    );
  }

  // VA-10: success is 200, including a save that changed nothing.
  @Post(':paperId/vehicle-allocations')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  async saveVehicleAllocations(
    @Param('paperId', ParseIdPipe)
    paperId: number,
    @Body()
    dto: SaveVehicleAllocationDto,
    @Req() req: AuthRequest,
  ) {
    return this.vehicleAllocationService.saveVehicleAllocations(
      paperId,
      dto,
      req.user.id,
    );
  }

  // VA-7.4: removes invalid allocations (keeping the evidence) and closes
  // resolved flags, without changing any quantity.
  @Post(':paperId/vehicle-allocations/reconcile')
  @HttpCode(200)
  @Roles('EMPLOYEE')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  async reconcileVehicleAllocations(
    @Param('paperId', ParseIdPipe)
    paperId: number,
    @Body()
    dto: ReconcileVehicleAllocationDto,
    @Req() req: AuthRequest,
  ) {
    return this.vehicleAllocationService.reconcileVehicleAllocations(
      paperId,
      dto,
      req.user.id,
    );
  }
}
