/**
 * G-2 / G-9: database error helpers must recognise every shape the pg driver
 * adapter can surface. A raw pg error with only `.code = '40001'` used to skip
 * the serializable retry and become a 500.
 */
import { describe, expect, it } from 'vitest';
import {
  isCheckViolation,
  isForeignKeyViolation,
  isSerializationFailure,
  isTransactionTimeout,
  isUniqueViolation,
} from './db-errors.js';

describe('isSerializationFailure', () => {
  it.each([
    ['Prisma P2034', { code: 'P2034' }],
    ['raw pg code', { code: '40001' }],
    ['meta code', { meta: { code: '40001' } }],
    ['cause originalCode', { cause: { originalCode: '40001' } }],
    [
      'driver adapter originalCode',
      { meta: { driverAdapterError: { cause: { originalCode: '40001' } } } },
    ],
  ])('recognises %s', (_name, error) => {
    expect(isSerializationFailure(error)).toBe(true);
  });

  it.each([
    null,
    undefined,
    '40001',
    { code: '23505' },
    { code: 'P2002' },
    { meta: { code: '23505' } },
  ])('rejects %j', (error) => {
    expect(isSerializationFailure(error)).toBe(false);
  });
});

describe('other db error helpers', () => {
  it('isUniqueViolation recognises every shape', () => {
    for (const error of [
      { code: '23505' },
      { code: 'P2002' },
      { meta: { code: '23505' } },
      { cause: { originalCode: '23505' } },
      {
        meta: {
          driverAdapterError: { cause: { originalCode: '23505' } },
        },
      },
    ]) {
      expect(isUniqueViolation(error)).toBe(true);
    }
    expect(isUniqueViolation({ code: '40001' })).toBe(false);
  });

  it('isForeignKeyViolation recognises every shape', () => {
    for (const error of [
      { code: '23503' },
      { code: 'P2003' },
      { meta: { code: '23503' } },
      { cause: { originalCode: '23503' } },
      {
        meta: {
          driverAdapterError: { cause: { originalCode: '23503' } },
        },
      },
    ]) {
      expect(isForeignKeyViolation(error)).toBe(true);
    }
    expect(isForeignKeyViolation({ code: '23505' })).toBe(false);
  });

  it('isCheckViolation recognises every shape', () => {
    for (const error of [
      { code: '23514' },
      { meta: { code: '23514' } },
      { cause: { originalCode: '23514' } },
      {
        meta: {
          driverAdapterError: { cause: { originalCode: '23514' } },
        },
      },
    ]) {
      expect(isCheckViolation(error)).toBe(true);
    }
    expect(isCheckViolation({ code: '23505' })).toBe(false);
  });

  it('isTransactionTimeout recognises P2028 only', () => {
    expect(isTransactionTimeout({ code: 'P2028' })).toBe(true);
    expect(isTransactionTimeout({ code: 'P2034' })).toBe(false);
    expect(isTransactionTimeout(null)).toBe(false);
  });
});
