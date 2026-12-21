import { IsNumber, IsOptional, Max, Min } from 'class-validator';
import { QUANTITY_PRECISION } from '../orders.constants.js';
import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import {
  BlankToZero,
  EntityId,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

export class SaveNightEntriesDto {
  @EntityId()
  clientId!: number;

  @EntityId()
  productId!: number;

  // B8: blank or null in a submitted cell is an explicit 0. Omitted = no change.
  @BlankToZero()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(QUANTITY_PRECISION.MAX_ORDERED_QTY)
  orderedQty?: number | null;
}

/** An entry that carries an explicitly supplied quantity (the only kind that is processed). */
export type ExplicitNightEntry = SaveNightEntriesDto & { orderedQty: number };

export class SaveNightEntriesRequestDto {
  @SaveArray(() => SaveNightEntriesDto, { min: 1, max: 5000 })
  entries!: SaveNightEntriesDto[];

  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
