import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../../../transactions/auth/auth.guard.js';
import { RolesGuard } from '../../../transactions/auth/roles.guard.js';
import { Roles } from '../../../transactions/auth/roles.decorator.js';
import { ParseIdPipe } from '../../../../common/pipes/parse-id.pipe.js';
import { ClientProductRatesService } from './client-product-rates.service.js';
import { CreateClientProductRateDto } from './dto/create-client-product-rate.dto.js';
import { UpdateClientProductRateDto } from './dto/update-client-product-rate.dto.js';

type AuthRequest = Request & { user: { id: number } };

@Controller('client-product-rates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ClientProductRatesController {
  constructor(
    private readonly clientProductRatesService: ClientProductRatesService,
  ) {}

  @Get()
  findAll() {
    return this.clientProductRatesService.findAll();
  }

  @Get('active')
  findActive() {
    return this.clientProductRatesService.findActive();
  }

  @Get(':id')
  findById(@Param('id', ParseIdPipe) id: number) {
    return this.clientProductRatesService.findById(id);
  }

  @Post()
  create(@Body() dto: CreateClientProductRateDto, @Req() req: AuthRequest) {
    return this.clientProductRatesService.create(dto, req.user.id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateClientProductRateDto,
    @Req() req: AuthRequest,
  ) {
    return this.clientProductRatesService.update(id, dto, req.user.id);
  }

  @Delete(':id')
  delete(@Param('id', ParseIdPipe) id: number, @Req() req: AuthRequest) {
    return this.clientProductRatesService.delete(id, req.user.id);
  }
}
