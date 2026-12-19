import { describe, expect, it } from 'vitest';
import {
  normalizeEffectiveDate,
  normalizeEffectiveEndDate,
} from './rate-date.util.js';

describe('rate effective date handling (F-12)', () => {
  it('normalizes a date-only input to UTC midnight', () => {
    const d = normalizeEffectiveDate('2026-12-15');
    expect(d.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(normalizeEffectiveEndDate('2026-12-20').toISOString()).toBe(
      '2026-12-20T00:00:00.000Z',
    );
  });

  it('preserves rate ordering for date-only values', () => {
    const earlier = normalizeEffectiveDate('2026-12-15');
    const later = normalizeEffectiveDate('2026-12-20');
    expect(earlier.getTime()).toBeLessThan(later.getTime());
  });

  it('keeps an existing timestamp when an update sends the same calendar date', () => {
    const existing = new Date('2026-12-15T11:30:00.000Z');
    expect(normalizeEffectiveDate('2026-12-15', existing)).toBe(existing);
    expect(normalizeEffectiveDate('2026-12-16', existing).toISOString()).toBe(
      '2026-12-16T00:00:00.000Z',
    );
  });

  it('keeps a full ISO timestamp as sent', () => {
    const d = normalizeEffectiveDate('2026-12-15T11:30:00.000Z');
    expect(d.toISOString()).toBe('2026-12-15T11:30:00.000Z');
  });
});
