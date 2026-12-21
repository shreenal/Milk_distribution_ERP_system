import { applyDecorators } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNumber,
  Max,
  Min,
  ValidateBy,
  ValidateNested,
  type ValidationArguments,
} from 'class-validator';
import { toDecimal } from '../utils/money.util.js';

export const MAX_DB_INT = 2147483647;

/** B8: a blank or null editable cell saves as 0; an omitted field still fails. */
export const blankToZero = ({ value }: { value: unknown }): unknown =>
  value === '' || value === null ? 0 : value;

export const BlankToZero = () => Transform(blankToZero);

/** Database integer id: 1 .. 2147483647. */
export const EntityId = () => applyDecorators(IsInt(), Min(1), Max(MAX_DB_INT));

export const NoteCount = (max: number) =>
  applyDecorators(BlankToZero(), IsInt(), Min(0), Max(max));

export type DecimalFieldOptions = {
  min?: number;
  max?: number;
  maxDecimals?: number;
  numberMessage?: string | ((args: ValidationArguments) => string);
  minMessage?: string | ((args: ValidationArguments) => string);
  maxMessage?: string | ((args: ValidationArguments) => string);
  decimalsMessage?: string | ((args?: ValidationArguments) => string);
  blankToZero?: boolean;
};

function decimalField(options: DecimalFieldOptions) {
  const maxDecimals = options.maxDecimals ?? 2;
  const decorators: PropertyDecorator[] = [];

  if (options.blankToZero !== false) {
    decorators.push(BlankToZero());
  }

  decorators.push(
    IsNumber(
      { allowNaN: false, allowInfinity: false },
      options.numberMessage ? { message: options.numberMessage } : undefined,
    ),
  );

  if (options.min !== undefined) {
    decorators.push(
      Min(
        options.min,
        options.minMessage ? { message: options.minMessage } : undefined,
      ),
    );
  }

  if (options.max !== undefined) {
    decorators.push(
      Max(
        options.max,
        options.maxMessage ? { message: options.maxMessage } : undefined,
      ),
    );
  }

  decorators.push(
    ValidateBy({
      name: 'decimalPlaces',
      validator: {
        validate: (value: unknown): boolean =>
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          toDecimal(value).decimalPlaces() <= maxDecimals,
        defaultMessage:
          typeof options.decimalsMessage === 'string'
            ? () => options.decimalsMessage as string
            : (options.decimalsMessage ??
              ((a?: ValidationArguments) =>
                `${a?.property} must have at most ${maxDecimals} decimal places`)),
      },
    }),
  );

  return applyDecorators(...decorators);
}

export const Money2dp = (options: DecimalFieldOptions = {}) =>
  decimalField({ min: 0, maxDecimals: 2, ...options });

export const Qty2dp = (options: DecimalFieldOptions = {}) =>
  decimalField({ min: 0, maxDecimals: 2, ...options });

export type SaveArrayOptions = {
  min?: number;
  max?: number;
  unique?: boolean;
};

/** Nested save array with the common size and uniqueness checks. */
export const SaveArray = (
  type: () => new () => unknown,
  options: SaveArrayOptions = {},
) => {
  const decorators: PropertyDecorator[] = [
    IsArray(),
    ValidateNested({ each: true }),
    Type(type),
  ];

  if (options.min !== undefined) decorators.push(ArrayMinSize(options.min));
  if (options.max !== undefined) decorators.push(ArrayMaxSize(options.max));
  if (options.unique) decorators.push(ArrayUnique());

  return applyDecorators(...decorators);
};
