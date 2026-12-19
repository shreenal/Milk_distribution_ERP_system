import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../../transactions/auth/auth.guard.js';
import { RolesGuard } from '../../../transactions/auth/roles.guard.js';
import { Roles } from '../../../transactions/auth/roles.decorator.js';
import { ParseIdPipe } from '../../../../common/pipes/parse-id.pipe.js';

import { ProductsService } from './products.service.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductConfigurationQueryDto } from './dto/product-configuration-query.dto.js';
import { ProductsQueryDto } from './dto/products-query.dto.js';

@Controller('products')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll(@Query() query: ProductsQueryDto) {
    return this.productsService.findAll(query);
  }

  @Get('active')
  findActive() {
    return this.productsService.findActive();
  }

  @Get(':id/configuration')
  findConfiguration(
    @Param('id', ParseIdPipe) id: number,
    @Query() query: ProductConfigurationQueryDto,
  ) {
    return this.productsService.findConfigurationById(id, query);
  }

  @Get(':id')
  findById(@Param('id', ParseIdPipe) id: number) {
    return this.productsService.findById(id);
  }

  @Post()
  create(@Body() dto: CreateProductDto) {
    return this.productsService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateProductDto,
    @Req() req: { user: { id: number } },
  ) {
    return this.productsService.update(id, dto, req.user.id);
  }

  @Delete(':id')
  delete(@Param('id', ParseIdPipe) id: number) {
    return this.productsService.delete(id);
  }
}
