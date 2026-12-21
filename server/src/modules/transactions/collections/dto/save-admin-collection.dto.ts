import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import { CollectionAmount } from '../collection-amount.decorator.js';
import {
  EntityId,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

export class AdminCollectionEntryDto {
  @EntityId()
  clientId!: number;

  @CollectionAmount()
  onlineCollection?: number | null;

  @CollectionAmount()
  bankDeposit?: number | null;
}

export class SaveAdminCollectionsDto {
  @SaveArray(() => AdminCollectionEntryDto, { max: 1000 })
  entries!: AdminCollectionEntryDto[];

  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
