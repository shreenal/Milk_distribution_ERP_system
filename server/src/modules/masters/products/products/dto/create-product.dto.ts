import { Transform } from 'class-transformer';

import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import {
  HSN_CODE_MESSAGE,
  HSN_CODE_REGEX,
  MAX_GST_PERCENTAGE,
  PRODUCT_NAME_MAX_LENGTH,
} from '../products.constants.js';
import { DecimalNumber } from '../../../../../common/dto/decimal-number.decorator.js';
import { strictNumber } from '../../../../../common/dto/strict-number.transform.js';

export class CreateProductDto {
  /** Human label. Also the label frozen on new order and purchase lines. */
  @Transform(({ value }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(PRODUCT_NAME_MAX_LENGTH)
  name!: string;

  /** Optional GST tax classification. Not unique. Empty string clears it. */
  @IsOptional()
  @Transform(({ value }): unknown =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsString()
  @Matches(HSN_CODE_REGEX, { message: HSN_CODE_MESSAGE })
  hsn_code?: string | null;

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
