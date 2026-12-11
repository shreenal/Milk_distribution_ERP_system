import { describe, expect, it } from 'vitest';
import { calculateLineBilling } from './line-billing.util.js';

// PG worked examples: basic rates from the price list WEF 04/11/2026.
describe('calculateLineBilling', () => {
  it.each([
    ['Buffalo Ghee 1L PP, 1 box', 1, 10, '658.58', 5, 6585.8, 329.29, 6915.09],
    [
      'Buffalo Ghee 1L PP, 10 boxes',
      10,
      10,
      '658.58',
      5,
      65858,
      3292.9,
      69150.9,
    ],
    [
      'Buffalo Ghee 15L Tin (502.845 rounds half-up)',
      1,
      15,
      '670.46',
      5,
      10056.9,
      502.85,
      10559.75,
    ],
    ['Paneer 100g, 0% GST', 1, 4, '412.70', 0, 1650.8, 0, 1650.8],
    ['Tetrapack 1L, 0% GST', 1, 12, '62.09', 0, 745.08, 0, 745.08],
    ['18% slab', 2, 1, '100.00', 18, 200, 36, 236],
    ['zero quantity', 0, 10, '658.58', 5, 0, 0, 0],
  ])('%s', (_n, qty, pq, rate, gst, taxable, gstAmount, total) => {
    expect(calculateLineBilling(qty, pq, rate, gst)).toEqual({
      taxableAmount: taxable,
      gstAmount,
      totalAmount: total,
    });
  });

  it('rounds quantity to 2 decimals first', () => {
    expect(calculateLineBilling('0.125', 10, '658.58', 5)).toEqual(
      calculateLineBilling('0.13', 10, '658.58', 5),
    );
  });

  it('total is always exactly taxable + gst', () => {
    for (let i = 0; i < 2000; i++) {
      const r = calculateLineBilling(
        (Math.random() * 100).toFixed(2),
        [4.8, 10, 15, 20][i % 4],
        (Math.random() * 900 + 1).toFixed(2),
        [0, 5, 12, 18, 28][i % 5],
      );
      expect(Math.round((r.taxableAmount + r.gstAmount) * 100)).toBe(
        Math.round(r.totalAmount * 100),
      );
    }
  });
});
