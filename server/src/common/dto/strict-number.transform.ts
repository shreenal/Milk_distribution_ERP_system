/**
 * M-8: replaces @Type(() => Number), which turned true into 1 and '' / null into 0
 * before validation. Only a numeric string becomes a number; anything else is left
 * for the validators to reject.
 */
export const strictNumber = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' &&
  value.trim() !== '' &&
  Number.isFinite(Number(value))
    ? Number(value)
    : value;
