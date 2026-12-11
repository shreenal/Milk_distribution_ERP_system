import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { TrimmedName } from '../../../../../common/dto/trimmed-name.decorator.js';
import { strictNumber } from '../../../../../common/dto/strict-number.transform.js';

export class CreateTrayTypeDto {
  @Transform(strictNumber)
  @IsInt()
  brand_id!: number;

  @TrimmedName(50)
  color!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
