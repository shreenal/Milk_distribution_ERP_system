import { Transform } from 'class-transformer';

import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

import { MAX_GST_PERCENTAGE } from '../products.constants.js';
import { DecimalNumber } from '../../../../../common/dto/decimal-number.decorator.js';
import { strictNumber } from '../../../../../common/dto/strict-number.transform.js';

export class CreateProductDto {
  @Transform(strictNumber)
  @IsInt()
  brand_id!: number;

  @Transform(strictNumber)
  @IsInt()
  product_group_id!: number;

  @IsOptional()
  @Transform(strictNumber)
  @IsInt()
  product_type_id?: number | null;

  @IsOptional()
  @Transform(strictNumber)
  @IsInt()
  packaging_type_id?: number | null;

  @Transform(strictNumber)
  @DecimalNumber({ min: 0.01, max: 99999999.99, decimals: 2 })
  packaging_size!: number;

  @IsString()
  @MaxLength(20)
  packaging_unit!: string;

  @Transform(strictNumber)
  @IsInt()
  @Min(1)
  product_order_unit_id!: number;

  @IsOptional()
  @Transform(strictNumber)
  @DecimalNumber({ min: 0, max: MAX_GST_PERCENTAGE, decimals: 2 })
  gst_percentage?: number;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsBoolean()
  show_by_default?: boolean;

  @IsOptional()
  @Transform(strictNumber)
  @IsInt()
  display_order?: number | null;
}
