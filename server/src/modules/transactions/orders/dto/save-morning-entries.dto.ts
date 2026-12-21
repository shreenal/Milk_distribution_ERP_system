import { IsNumber, Min, Max, IsOptional } from 'class-validator';
import { QUANTITY_PRECISION } from '../orders.constants.js';
import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import {
  BlankToZero,
  EntityId,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

export class SaveMorningEntriesDto {
  @EntityId()
  clientId!: number;

  @EntityId()
  productId!: number;

  // B8: blank or null in a submitted cell is an explicit 0. Omitted = no change.
  @BlankToZero()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(QUANTITY_PRECISION.MAX_DELIVERED_QTY)
  deliveredQty?: number | null;
}

export type ExplicitMorningEntry = SaveMorningEntriesDto & {
  deliveredQty: number;
};

export class SaveMorningEntriesRequestDto {
  @SaveArray(() => SaveMorningEntriesDto, { min: 1, max: 5000 })
  entries!: SaveMorningEntriesDto[];

  // OD-12.7: required. Only an explicit null skips validation (no @IsOptional()).
  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
