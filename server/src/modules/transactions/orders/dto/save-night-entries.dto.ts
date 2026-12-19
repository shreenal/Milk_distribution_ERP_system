import {
  IsArray,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
  ArrayMaxSize,
  IsInt,
  ArrayMinSize,
} from 'class-validator';
import { QUANTITY_PRECISION } from '../orders.constants.js';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';

export class SaveNightEntriesDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  clientId!: number;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  productId!: number;

  // B8: blank or null in a submitted cell is an explicit 0. Omitted = no change.
  @Transform(({ value }: TransformFnParams) => {
    if (value === '' || value === null) return 0;
    return value as number | null | undefined;
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(QUANTITY_PRECISION.MAX_ORDERED_QTY)
  orderedQty?: number | null;
}

/** An entry that carries an explicitly supplied quantity (the only kind that is processed). */
export type ExplicitNightEntry = SaveNightEntriesDto & { orderedQty: number };

export class SaveNightEntriesRequestDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => SaveNightEntriesDto)
  entries!: SaveNightEntriesDto[];

  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
