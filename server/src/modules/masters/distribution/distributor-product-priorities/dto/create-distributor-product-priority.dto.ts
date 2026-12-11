import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class CreateDistributorProductPriorityDto {
  @IsInt()
  group_id!: number;

  @IsInt()
  product_id!: number;

  @IsInt()
  distributor_id!: number;

  @IsInt()
  @Min(1) // 0 is reserved for the primary supplier (OD-8.2)
  priority!: number;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
