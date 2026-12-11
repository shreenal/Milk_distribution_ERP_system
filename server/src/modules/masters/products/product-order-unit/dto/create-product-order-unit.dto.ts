import { Transform } from 'class-transformer';

import { IsEnum, IsInt, Min } from 'class-validator';

import { PricingUnit } from '../../../../../generated/prisma/client.js';
import { DecimalNumber } from '../../../../../common/dto/decimal-number.decorator.js';
import { strictNumber } from '../../../../../common/dto/strict-number.transform.js';

export class CreateProductOrderUnitDto {
  @Transform(strictNumber)
  @IsInt()
  @Min(1)
  order_unit_type_id!: number;

  @Transform(strictNumber)
  @IsInt()
  @Min(1)
  units_per_order_unit!: number;

  @Transform(strictNumber)
  @DecimalNumber({ min: 0.001, max: 9999999.999, decimals: 3 })
  pricing_quantity!: number;

  @IsEnum(PricingUnit)
  pricing_unit!: PricingUnit;
}
