import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { OrdersService } from './orders.service.js';
import { OrderRepriceService } from './services/order-reprice.service.js';
import { RepriceOrdersDto } from './dto/reprice-orders.dto.js';

import { JwtAuthGuard } from '../auth/auth.guard.js';

import { RolesGuard } from '../auth/roles.guard.js';

import { Roles } from '../auth/roles.decorator.js';
import { SaveNightEntriesRequestDto } from './dto/save-night-entries.dto.js';
import { SaveMorningEntriesRequestDto } from './dto/save-morning-entries.dto.js';
import { Query, ParseEnumPipe } from '@nestjs/common';
import { SupplyCategory } from '../../../generated/prisma/client.js';
import { AddProductDto } from './dto/add-product.dto.js';
import { Throttle } from '@nestjs/throttler';
import {
  THROTTLE,
  throttleOptions,
} from '../../../common/http/throttle.constants.js';
import { ExpectedUpdatedAtQuery } from '../../../common/dto/expected-updated-at-query.decorator.js';
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';
import type { AuthRequest } from '../../../common/auth/auth-request.js';

@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly orderRepriceService: OrderRepriceService,
  ) {}

  @Get('sheet/:sheetId')
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async getSheet(@Param('sheetId', ParseIdPipe) sheetId: number) {
    return this.ordersService.getSheetService(sheetId);
  }

  @Get('products')
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async getAvailableProducts(
    @Query('category', new ParseEnumPipe(SupplyCategory))
    category: SupplyCategory,
  ) {
    return this.ordersService.getAvailableProducts(category);
  }

  @Get('sheet/:sheetId/items')
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async getSheetItems(
    @Param('sheetId', ParseIdPipe)
    sheetId: number,
    @Req() req: AuthRequest,
  ) {
    return this.ordersService.getSheetItemsService(sheetId, req.user.role);
  }

  @Post('sheet/:sheetId/night-save')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async saveNightEntries(
    @Param('sheetId', ParseIdPipe) sheetId: number,
    @Body() dto: SaveNightEntriesRequestDto,
    @Req() req: AuthRequest,
  ) {
    return await this.ordersService.saveNightEntriesService(
      sheetId,
      dto.entries,
      dto.expectedUpdatedAt,
      req.user.id,
    );
  }

  @Post('sheet/:sheetId/morning-save')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async saveMorningEntries(
    @Param('sheetId', ParseIdPipe)
    sheetId: number,
    @Body() dto: SaveMorningEntriesRequestDto,
    @Req() req: AuthRequest,
  ) {
    return this.ordersService.saveMorningEntriesService(
      sheetId,

      dto.entries,
      dto.expectedUpdatedAt,
      req.user.id,
    );
  }

  @Post('sheet/:sheetId/products')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async addProduct(
    @Param('sheetId', ParseIdPipe) sheetId: number,
    @Body() dto: AddProductDto,
    @Req() req: AuthRequest,
  ) {
    return this.ordersService.addProductToSheet(sheetId, dto, req.user.id);
  }

  // OD-17: admin only, REOPENED papers only. dryRun reports without writing.
  @Post('paper/:paperId/reprice')
  @Throttle(throttleOptions(THROTTLE.ADMIN_HEAVY))
  @Roles('ADMIN')
  @HttpCode(200)
  async repricePaper(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: RepriceOrdersDto,
    @Req() req: AuthRequest,
  ) {
    return this.orderRepriceService.reprice(paperId, dto, req.user);
  }

  @Delete('sheet/:sheetId/products/:productId')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async removeProduct(
    @Param('sheetId', ParseIdPipe) sheetId: number,
    @Param('productId', ParseIdPipe) productId: number,
    @ExpectedUpdatedAtQuery() token: string | null,
    @Req() req: AuthRequest,
  ) {
    // C5 / OD-12.7: the shared query-token decorator owns omission/blank/null
    // handling; the service keeps the ISO parse and compare order.
    return this.ordersService.removeProductFromSheet(
      sheetId,
      productId,
      token,
      req.user.id,
    );
  }
}
