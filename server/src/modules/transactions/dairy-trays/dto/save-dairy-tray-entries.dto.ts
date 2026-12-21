import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import { MAX_SAVE_ENTRIES } from '../dairy-trays.constants.js';
import { SaveDairyTrayEntryDto } from './save-dairy-tray-entry.dto.js';
import { SaveArray } from '../../../../common/dto/save-field.decorators.js';

export class SaveDairyTrayEntriesDto {
  // DT-4.3: 1 to 5,000 entries. An empty array is rejected.
  @SaveArray(() => SaveDairyTrayEntryDto, {
    min: 1,
    max: MAX_SAVE_ENTRIES,
  })
  entries!: SaveDairyTrayEntryDto[];

  // DT-9.2: mandatory. Omitted = 400. Explicit null is only ever a 409 here,
  // because the header always carries a token (same contract as Client Trays).
  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
