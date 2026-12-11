import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ProductOrderUnitsRepository } from './product-order-units.repository.js';
import { OrderUnitTypesRepository } from '../order-unit-types/order-unit-types.repository.js';

import { CreateProductOrderUnitDto } from './dto/create-product-order-unit.dto.js';
import { UpdateProductOrderUnitDto } from './dto/update-product-order-unit.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
@Injectable()
export class ProductOrderUnitsService {
  constructor(
    private readonly productOrderUnitsRepository: ProductOrderUnitsRepository,
    private readonly orderUnitTypesRepository: OrderUnitTypesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.productOrderUnitsRepository.findAll();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const productOrderUnit = await this.productOrderUnitsRepository.findById(
      id,
      db,
    );

    if (!productOrderUnit) {
      throw new NotFoundException(
        `Product Order Unit with ID ${id} not found.`,
      );
    }

    return productOrderUnit;
  }

  async create(dto: CreateProductOrderUnitDto) {
    const orderUnitType = await this.orderUnitTypesRepository.findById(
      dto.order_unit_type_id,
    );

    if (!orderUnitType) {
      throw new NotFoundException(
        `Order Unit Type with ID ${dto.order_unit_type_id} not found.`,
      );
    }

    return this.productOrderUnitsRepository.create(dto);
  }

  async update(id: number, dto: UpdateProductOrderUnitDto) {
    // OD-10.12: the usage guard and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      const conversionChange =
        (dto.units_per_order_unit !== undefined &&
          dto.units_per_order_unit !== existing.units_per_order_unit) ||
        (dto.pricing_quantity !== undefined &&
          !existing.pricing_quantity.equals(dto.pricing_quantity)) ||
        (dto.pricing_unit !== undefined &&
          dto.pricing_unit !== existing.pricing_unit) ||
        (dto.order_unit_type_id !== undefined &&
          dto.order_unit_type_id !== existing.order_unit_type_id);

      if (
        conversionChange &&
        (await this.productOrderUnitsRepository.countUsage(id, tx)) > 0
      ) {
        throw new ConflictException(
          'This order unit is used by products that appear in orders or purchases. Create a new order unit and point the products to it instead.',
        );
      }

      if (dto.order_unit_type_id !== undefined) {
        const orderUnitType = await this.orderUnitTypesRepository.findById(
          dto.order_unit_type_id,
        );
        if (!orderUnitType) {
          throw new NotFoundException(
            `Order Unit Type with ID ${dto.order_unit_type_id} not found.`,
          );
        }
      }

      return this.productOrderUnitsRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);

    return this.productOrderUnitsRepository.delete(id);
  }
}
