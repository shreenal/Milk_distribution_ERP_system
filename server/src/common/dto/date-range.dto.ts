import { BadRequestException } from '@nestjs/common';
import { parseStrictDate } from '../../modules/transactions/paper/paper-date.util.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export type RecalculationRangeMessages = {
  invalidRange: string;
  dateOrder: string;
  tooLong: (maxDays: number) => string;
};

export function validateRecalculationRange(
  fromDate: string,
  toDate: string,
  maxDays: number,
  messages: RecalculationRangeMessages,
): { from: Date; to: Date } {
  const from = parseStrictDate(fromDate);
  const to = parseStrictDate(toDate);

  if (!from || !to) {
    throw new BadRequestException(messages.invalidRange);
  }

  if (from.getTime() > to.getTime()) {
    throw new BadRequestException(messages.dateOrder);
  }

  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;

  if (days > maxDays) {
    throw new BadRequestException(messages.tooLong(maxDays));
  }

  return { from, to };
}
