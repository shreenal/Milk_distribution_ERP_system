import {
  Controller,
  Get,
  Param,
  BadRequestException,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { ClientStatementService } from './client-statement.service.js';
import { ClientStatementQueryDto } from './dto/client-statment-query.dto.js';

import { JwtAuthGuard } from '../../transactions/auth/auth.guard.js';
import { RolesGuard } from '../../transactions/auth/roles.guard.js';
import { Roles } from '../../transactions/auth/roles.decorator.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import { parseStrictDate } from '../../transactions/paper/paper-date.util.js';

@Controller('reports/client-statements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClientStatementController {
  constructor(
    private readonly clientStatementService: ClientStatementService,
  ) {}

  @Get(':clientId')
  @Roles('EMPLOYEE')
  async generateStatement(
    @Param('clientId', ParseIdPipe) clientId: number,
    @Query() query: ClientStatementQueryDto,
    @Req() req: { user: { role: string } },
  ) {
    const from = parseStrictDate(query.from);
    const to = parseStrictDate(query.to);
    if (!from || !to) throw new BadRequestException('Invalid date format');

    return this.clientStatementService.generateStatement(
      clientId,
      query.category,
      from,
      to,
      req.user.role,
    );
  }
}
