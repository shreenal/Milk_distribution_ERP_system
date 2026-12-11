import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trimStringTransform } from '../../../../common/utils/trim-string.transform.js';

// OD-17: admin reprice of a REOPENED paper.
export class RepriceOrdersDto {
  @Transform(trimStringTransform)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;

  // true = compute and report the differences, write nothing.
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
