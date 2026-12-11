import { Transform } from 'class-transformer';
import { trimStringTransform } from '../../../../common/utils/trim-string.transform.js';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { OrderPaperStatus } from '../../../../generated/prisma/client.js';

// FIX H5 (production review): `reason` is the audit trail for reopening an
// already-finalized financial paper (order_paper.reopen_reason).
// Trimmed before validation so a whitespace-only reason is rejected.
export class ReopenPaperDto {
  @Transform(trimStringTransform)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;

  // PA-11.8
  @IsOptional()
  @IsEnum(OrderPaperStatus)
  expectedStatus?: OrderPaperStatus;
}
