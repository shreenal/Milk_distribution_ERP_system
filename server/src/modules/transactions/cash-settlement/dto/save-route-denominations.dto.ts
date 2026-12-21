import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import { CASH_SETTLEMENT_LIMITS } from '../cash-settlement.constants.js';
import { DecimalNumber } from '../../../../common/dto/decimal-number.decorator.js';
import {
  BlankToZero,
  EntityId,
  NoteCount,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

const MAX_NOTES = CASH_SETTLEMENT_LIMITS.MAX_NOTE_COUNT;

export class SaveRouteDenominationsDto {
  @SaveArray(() => RouteDenominationDto, {
    max: CASH_SETTLEMENT_LIMITS.MAX_ENTRIES,
  })
  denominations!: RouteDenominationDto[];

  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}

export class RouteDenominationDto {
  @EntityId()
  sheetId!: number;

  @NoteCount(MAX_NOTES)
  note2000!: number;

  @NoteCount(MAX_NOTES)
  note500!: number;

  @NoteCount(MAX_NOTES)
  note200!: number;

  @NoteCount(MAX_NOTES)
  note100!: number;

  @NoteCount(MAX_NOTES)
  note50!: number;

  @NoteCount(MAX_NOTES)
  note20!: number;

  @NoteCount(MAX_NOTES)
  note10!: number;

  @BlankToZero()
  @DecimalNumber({
    min: 0,
    max: CASH_SETTLEMENT_LIMITS.MAX_COIN_AMOUNT,
    decimals: 2,
  })
  coins!: number;
}
