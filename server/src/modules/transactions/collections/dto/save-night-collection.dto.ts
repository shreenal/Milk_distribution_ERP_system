import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import { CollectionAmount } from '../collection-amount.decorator.js';
import {
  EntityId,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

export class NightCollectionEntryDto {
  @EntityId()
  clientId!: number;

  @CollectionAmount()
  officeCashCollection?: number | null;
}

export class SaveNightCollectionsDto {
  @SaveArray(() => NightCollectionEntryDto, { max: 1000 })
  entries!: NightCollectionEntryDto[];

  // CD-9.1: required. Only an explicit null skips validation (no @IsOptional()).
  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
