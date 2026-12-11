import { istDayBoundsUtc } from '../../modules/transactions/paper/paper-date.util.js';

/**
 * True if the range is effective on the IST calendar day named by
 * `calendarDate` (a UTC-midnight Date, like a sale date). Same rule as Orders
 * OD-9.1 and Purchase PD-26. effective_to === null means open-ended;
 * effective_to is inclusive of its day.
 */
export function isEffectiveOn(
  range: { effective_from: Date; effective_to: Date | null },
  calendarDate: Date,
): boolean {
  const { start, end } = istDayBoundsUtc(calendarDate);
  if (range.effective_from.getTime() >= end.getTime()) return false;
  return (
    range.effective_to === null ||
    range.effective_to.getTime() >= start.getTime()
  );
}
