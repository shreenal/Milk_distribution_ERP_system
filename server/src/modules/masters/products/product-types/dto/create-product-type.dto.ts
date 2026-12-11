import { IsInt } from 'class-validator';
import { Transform } from 'class-transformer';
import { TrimmedName } from '../../../../../common/dto/trimmed-name.decorator.js';
import { strictNumber } from '../../../../../common/dto/strict-number.transform.js';

export class CreateProductTypeDto {
  @Transform(strictNumber)
  @IsInt()
  brand_id!: number;

  @TrimmedName(100)
  name!: string;
}
