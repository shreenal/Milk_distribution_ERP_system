import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { TrimmedName } from '../../../../../common/dto/trimmed-name.decorator.js';

export class CreateEmployeeDto {
  @TrimmedName(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  contact?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
