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
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

export class RouteExpenseDto {
  // CS-6.2: with an id the line is updated in place (stable id); without one it is added.
  @IsOptional()
  @EntityId()
  id?: number;

  @EntityId()
  sheetId!: number;

  @EntityId()
  expenseTypeId!: number;

  // CS-5.4: zero is rejected (S13); the cap is a placeholder (CS-16.1).
  // B8: a blank or null editable numeric cell is 0; the minimum still rejects 0.
  @BlankToZero()
  @DecimalNumber({
    min: CASH_SETTLEMENT_LIMITS.MIN_EXPENSE_AMOUNT,
    max: CASH_SETTLEMENT_LIMITS.MAX_EXPENSE_AMOUNT,
    decimals: 2,
  })
  amount!: number;
}

export class SaveRouteExpensesDto {
  @SaveArray(() => RouteExpenseDto, {
    max: CASH_SETTLEMENT_LIMITS.MAX_ENTRIES,
  })
  expenses!: RouteExpenseDto[];

  // CS-6.3: nothing is deleted by omission; deletion is explicit, by saved line id.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CASH_SETTLEMENT_LIMITS.MAX_ENTRIES)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  deletedExpenseIds?: number[];

  // CS-10.1: required. Only an explicit null passes the DTO (and is a 409).
  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;
}
