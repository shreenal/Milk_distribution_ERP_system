import { IsBoolean, IsDateString, IsInt, IsOptional } from 'class-validator';
import { DecimalNumber } from '../../../../../common/dto/decimal-number.decorator.js';

export class CreateDistributorProductRatesDto {
  @IsInt()
  product_link_id!: number;

  @DecimalNumber({ min: 0, max: 99999999.99, decimals: 2 })
  purchase_rate!: number;

  @DecimalNumber({ min: 0, max: 99999999.99, decimals: 2 })
  selling_rate!: number;

  @IsOptional()
  @IsDateString()
  effective_from?: string;

  @IsOptional()
  @IsDateString()
  effective_to?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
