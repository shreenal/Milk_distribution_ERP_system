import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { SupplyCategory } from '../../../../../generated/prisma/client.js';
import { DecimalNumber } from '../../../../../common/dto/decimal-number.decorator.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateClientAdjustmentDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  clientId!: number;

  @IsEnum(SupplyCategory)
  category!: SupplyCategory;

  // Signed: positive adds to what the client owes, negative reduces it.
  // E1 / F-08: at most 2 decimals and never zero.
  @DecimalNumber({ min: -9999999999.99, max: 9999999999.99, decimals: 2 })
  @NotEquals(0, { message: 'amount must not be zero' })
  amount!: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'effectiveDate must be in YYYY-MM-DD format',
  })
  effectiveDate!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;
}
