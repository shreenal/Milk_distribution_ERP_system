import { IsEnum } from 'class-validator';
import { SupplyCategory } from '../../../../generated/prisma/client.js';
import { MAX_RETURNED_TRAYS } from '../client-trays.constants.js';
import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import {
  EntityId,
  NoteCount,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

export class SaveTrayReturnDto {
  @EntityId()
  clientId!: number;

  @EntityId()
  trayTypeId!: number;

  @IsEnum(SupplyCategory)
  category!: SupplyCategory;

  // B8: blank or null means 0, the same as an explicit 0.
  @NoteCount(MAX_RETURNED_TRAYS)
  returned!: number; // ✓ ONLY operator-entered field
}

export class SaveTrayEntriesRequestDto {
  @SaveArray(() => SaveTrayReturnDto, { min: 1, max: 5000 })
  entries!: SaveTrayReturnDto[];

  // Decision 15: mandatory. Only an explicit null is allowed, and only for
  // the first save of a sheet whose token is still empty (same contract as
  // Orders, OD-12.7). Omitted = 400, stale = 409.
  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
