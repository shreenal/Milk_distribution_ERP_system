import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import { EntityId } from '../../../../common/dto/save-field.decorators.js';

export class AddProductDto {
  @EntityId()
  productId!: number;

  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
