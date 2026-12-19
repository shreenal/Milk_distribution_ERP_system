import {
  BadRequestException,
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
import type { Request } from 'express';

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
import { ParseIdPipe } from '../../../common/pipes/parse-id.pipe.js';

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
    @Req() req: { user: { role: string } },
  ) {
    return this.ordersService.getSheetItemsService(sheetId, req.user.role);
  }

  @Post('sheet/:sheetId/night-save')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async saveNightEntries(
    @Param('sheetId', ParseIdPipe) sheetId: number,
    @Body() dto: SaveNightEntriesRequestDto,
    @Req() req: Request & { user: { id: number } },
  ) {
    return await this.ordersService.saveNightEntriesService(
      sheetId,
      dto.entries,
      dto.expectedUpdatedAt,
      req.user.id,
    );
  }

  @Post('sheet/:sheetId/morning-save')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async saveMorningEntries(
    @Param('sheetId', ParseIdPipe)
    sheetId: number,
    @Body() dto: SaveMorningEntriesRequestDto,
    @Req() req: Request & { user: { id: number } },
  ) {
    return this.ordersService.saveMorningEntriesService(
      sheetId,

      dto.entries,
      dto.expectedUpdatedAt,
      req.user.id,
    );
  }

  @Post('sheet/:sheetId/products')
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async addProduct(
    @Param('sheetId', ParseIdPipe) sheetId: number,
    @Body() dto: AddProductDto,
    @Req() req: Request & { user: { id: number } },
  ) {
    return this.ordersService.addProductToSheet(sheetId, dto, req.user.id);
  }

  // OD-17: admin only, REOPENED papers only. dryRun reports without writing.
  @Post('paper/:paperId/reprice')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Roles('ADMIN')
  @HttpCode(200)
  async repricePaper(
    @Param('paperId', ParseIdPipe) paperId: number,
    @Body() dto: RepriceOrdersDto,
    @Req() req: Request & { user: { id: number } },
  ) {
    return this.orderRepriceService.reprice(paperId, dto, req.user);
  }

  @Delete('sheet/:sheetId/products/:productId')
  @Roles('EMPLOYEE')
  @HttpCode(200)
  async removeProduct(
    @Param('sheetId', ParseIdPipe) sheetId: number,
    @Param('productId', ParseIdPipe) productId: number,
    @Query('expectedUpdatedAt') expectedUpdatedAt?: string,
    @Req() req?: Request & { user: { id: number } },
  ) {
    // OD-12.7: omission is invalid. Explicit null is sent as the literal text "null".
    if (expectedUpdatedAt === undefined || expectedUpdatedAt === '') {
      throw new BadRequestException(
        'expectedUpdatedAt is required. Send the last itemsUpdatedAt, or the literal "null" if the sheet has never been saved.',
      );
    }
    // a query string cannot carry a JSON null, so the literal text "null" is the
    // explicit-null token; any other value is parsed by the service
    const token = expectedUpdatedAt === 'null' ? null : expectedUpdatedAt;
    return this.ordersService.removeProductFromSheet(
      sheetId,
      productId,
      token,
      req?.user.id ?? null,
    );
  }
}
