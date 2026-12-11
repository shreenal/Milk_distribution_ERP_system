import { applyDecorators, BadRequestException } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';
import { ERROR_MESSAGES } from './paper.constants.js';

// PA-5.7: an empty query value (`?status=`) means "not given".
export const emptyToUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value;

// Query parameters stay text; the service checks them. A DTO made only of
// these is enough for the global ValidationPipe (forbidNonWhitelisted) to
// reject unknown and repeated parameters.
export const OptionalQueryText = () =>
  applyDecorators(IsOptional(), Transform(emptyToUndefined), IsString());

/** Plain integer text only (PA-5.4): no 1.0, 1e3, 0x10. Absent = undefined. */
export function parseQueryInt(
  name: string,
  value: string | undefined,
  max: number,
): number | undefined {
  if (value === undefined) return undefined;
  if (!/^-?\d{1,10}$/.test(value)) {
    throw new BadRequestException(ERROR_MESSAGES.INVALID_QUERY_INT(name));
  }
  const n = Number(value);
  if (n > max) {
    throw new BadRequestException(
      ERROR_MESSAGES.QUERY_INT_TOO_LARGE(name, max),
    );
  }
  return n;
}

// PA-20.9 / PA-10.13. Text cells that start with = + - @ are prefixed with a
// quote so a spreadsheet never runs them as a formula.
export function toCsv(headers: string[], rows: unknown[][]): string {
  const cell = (v: unknown): string => {
    let s: string;

    if (v === null || v === undefined) {
      s = '';
    } else if (v instanceof Date) {
      s = v.toISOString();
    } else if (typeof v === 'string') {
      s = v;
    } else if (
      typeof v === 'number' ||
      typeof v === 'boolean' ||
      typeof v === 'bigint'
    ) {
      s = String(v);
    } else {
      s = JSON.stringify(v) ?? '';
    }

    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }

    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (
    [headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
  );
}
