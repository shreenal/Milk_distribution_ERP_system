import { applyDecorators } from '@nestjs/common';
import { IsNumber, Max, Min, ValidateBy } from 'class-validator';
import { toDecimal } from '../utils/money.util.js';

/**
 * M-8: replaces IsNumber({ maxDecimalPlaces }), which throws a TypeError on
 * exponent-form numbers such as 1e-7 (a masked 500). Exact Decimal check instead.
 */
export const DecimalNumber = (o: {
  min: number;
  max: number;
  decimals: number;
}) =>
  applyDecorators(
    IsNumber({ allowNaN: false, allowInfinity: false }),
    Min(o.min),
    Max(o.max),
    ValidateBy({
      name: 'decimalPlaces',
      validator: {
        validate: (value: unknown): boolean =>
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          toDecimal(value).decimalPlaces() <= o.decimals,
        defaultMessage: (args?: { property?: string }): string =>
          `${args?.property} must have at most ${o.decimals} decimal places`,
      },
    }),
  );
