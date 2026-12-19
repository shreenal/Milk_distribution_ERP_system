import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../../transactions/auth/auth.guard.js';
import { RolesGuard } from '../../../transactions/auth/roles.guard.js';
import { Roles } from '../../../transactions/auth/roles.decorator.js';
import { ParseIdPipe } from '../../../../common/pipes/parse-id.pipe.js';
import { ClientAdjustmentsService } from './client-adjustments.service.js';
import { CreateClientAdjustmentDto } from './dto/create-client-adjustment.dto.js';

// E1: ADMIN-only adjustments for client dues before go-live or corrections.
@Controller('client-adjustments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ClientAdjustmentsController {
  constructor(
    private readonly clientAdjustmentsService: ClientAdjustmentsService,
  ) {}

  @Get(':clientId')
  findByClient(@Param('clientId', ParseIdPipe) clientId: number) {
    return this.clientAdjustmentsService.findByClient(clientId);
  }

  @Post()
  create(
    @Body() dto: CreateClientAdjustmentDto,
    @Req() req: { user: { id: number } },
  ) {
    return this.clientAdjustmentsService.create(dto, req.user.id);
  }

  @Delete(':id')
  delete(
    @Param('id', ParseIdPipe) id: number,
    @Req() req: { user: { id: number } },
  ) {
    return this.clientAdjustmentsService.delete(id, req.user.id);
  }
}
