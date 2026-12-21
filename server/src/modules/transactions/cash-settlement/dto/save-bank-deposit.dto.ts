import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';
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

export class BankDepositDto {
  @IsOptional()
  @EntityId()
  id?: number;

  @EntityId()
  bankId!: number;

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

export class SaveBankDepositsDto {
  @SaveArray(() => BankDepositDto, {
    max: CASH_SETTLEMENT_LIMITS.MAX_ENTRIES,
  })
  bankDeposits!: BankDepositDto[];

  // CS-9.3: nothing is deleted by omission; deletion is explicit, by deposit id.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CASH_SETTLEMENT_LIMITS.MAX_ENTRIES)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  deletedDepositIds?: number[];

  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
