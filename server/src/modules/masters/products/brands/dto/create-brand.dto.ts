import { IsBoolean, IsEnum, IsInt, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';
import { GatepassDatePolicy } from '../../../../../generated/prisma/client.js';
import { TrimmedName } from '../../../../../common/dto/trimmed-name.decorator.js';
import { strictNumber } from '../../../../../common/dto/strict-number.transform.js';

export class CreateBrandDto {
  @TrimmedName(100)
  name!: string;

  @Transform(strictNumber)
  @IsInt()
  dairy_id!: number;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsEnum(GatepassDatePolicy)
  gatepass_date_policy?: GatepassDatePolicy;
}
