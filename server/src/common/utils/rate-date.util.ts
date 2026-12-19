import { parseStrictDate } from '../../modules/transactions/paper/paper-date.util.js';

/**
 * F-12: rate effective dates are business dates. A date-only input
 * (YYYY-MM-DD) is stored as UTC midnight, consistently on create and update.
 * A full ISO timestamp is kept as sent. When an update sends the same
 * calendar date as the stored row, the stored time is kept so an edit never
 * truncates a timestamp or changes rate ordering.
 */
export function normalizeEffectiveDate(
  value: string,
  existing?: Date | null,
): Date {
  const dateOnly = parseStrictDate(value);
  if (dateOnly) {
    if (existing && existing.toISOString().slice(0, 10) === value) {
      return existing;
    }
    return dateOnly;
  }
  return new Date(value);
}

export function normalizeEffectiveEndDate(value: string): Date {
  return parseStrictDate(value) ?? new Date(value);
}
