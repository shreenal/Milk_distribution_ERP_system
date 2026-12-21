import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import { CollectionAmount } from '../collection-amount.decorator.js';
import {
  EntityId,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

export class MorningCollectionEntryDto {
  @EntityId()
  clientId!: number;

  @CollectionAmount()
  cashCollection?: number | null;

  @CollectionAmount()
  chequeCollection?: number | null;
}

export class SaveMorningCollectionsDto {
  @SaveArray(() => MorningCollectionEntryDto, { max: 1000 })
  entries!: MorningCollectionEntryDto[];

  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
