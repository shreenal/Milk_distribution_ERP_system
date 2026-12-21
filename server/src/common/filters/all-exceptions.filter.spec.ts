import {
  BadRequestException,
  ConflictException,
  HttpException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { TRANSACTION_TIMED_OUT_MESSAGE } from '../transactions/transaction.constants.js';

function runFilter(exception: unknown) {
  const headers: Record<string, string> = {};
  let status = 0;
  let body: any;
  const response = {
    setHeader: (k: string, v: string) => {
      headers[k] = v;
    },
    status: (s: number) => {
      status = s;
      return response;
    },
    json: (b: unknown) => {
      body = b;
    },
  };
  const request = { requestId: 'req-test', method: 'POST', url: '/x' };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  };
  new AllExceptionsFilter().catch(exception, host as never);
  return { status, body, headers };
}

describe('G-13 error contract (AllExceptionsFilter)', () => {
  it('G-13 string BadRequestException has statusCode, code VALIDATION, message and requestId', () => {
    const r = runFilter(new BadRequestException('bad input'));
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION',
      message: 'bad input',
      requestId: 'req-test',
    });
  });

  it('G-13 object BadRequestException keeps message and details and gains statusCode and code', () => {
    const r = runFilter(
      new BadRequestException({ message: 'bad rows', details: ['a', 'b'] }),
    );
    expect(r.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION',
      message: 'bad rows',
      details: ['a', 'b'],
      requestId: 'req-test',
    });
  });

  it('G-13 ValidationPipe string-array message is preserved as an array', () => {
    const r = runFilter(
      new BadRequestException({
        message: ['a must be a number', 'b must be a string'],
        error: 'Bad Request',
        statusCode: 400,
      }),
    );
    expect(r.body.message).toEqual([
      'a must be a number',
      'b must be a string',
    ]);
    expect(r.body.code).toBe('VALIDATION');
    expect(r.body.statusCode).toBe(400);
  });

  it('G-13 timeout and serialization conflicts get TIMEOUT / SERIALIZATION, keep message, and send Retry-After', () => {
    const timeout = runFilter(
      new ConflictException(TRANSACTION_TIMED_OUT_MESSAGE),
    );
    expect(timeout.status).toBe(409);
    expect(timeout.body).toMatchObject({
      statusCode: 409,
      code: 'TIMEOUT',
      message: TRANSACTION_TIMED_OUT_MESSAGE,
      requestId: 'req-test',
    });
    expect(timeout.headers['Retry-After']).toBe('1');

    const ser = runFilter(
      new ConflictException(
        'Your request conflicted with another update and could not be completed. Please retry.',
      ),
    );
    expect(ser.body.code).toBe('SERIALIZATION');
    expect(ser.headers['Retry-After']).toBe('1');
  });

  it('G-13 return discrepancy conflict gets RETURN_CONFLICT; stale conflict gets STALE without Retry-After', () => {
    const returned = runFilter(
      new ConflictException({
        message:
          'This change would leave returned trays higher than the outstanding balance. Correct the returns first, then repeat the change',
        code: 'RETURN_CONFLICT',
      }),
    );
    expect(returned.body.code).toBe('RETURN_CONFLICT');
    expect(returned.headers['Retry-After']).toBeUndefined();

    const stale = runFilter(
      new ConflictException('Collections data has changed'),
    );
    expect(stale.body.code).toBe('STALE');
    expect(stale.headers['Retry-After']).toBeUndefined();
  });

  it('G-13 D3 a 429 is code RATE_LIMITED with the same message; another unmapped 4xx stays VALIDATION', () => {
    const limited = runFilter(
      new HttpException('ThrottlerException: Too Many Requests', 429),
    );
    expect(limited.status).toBe(429);
    expect(limited.body).toMatchObject({
      statusCode: 429,
      code: 'RATE_LIMITED',
      message: 'ThrottlerException: Too Many Requests',
      requestId: 'req-test',
    });
    expect(limited.headers['Retry-After']).toBeUndefined();

    const teapot = runFilter(new HttpException('teapot', 418));
    expect(teapot.status).toBe(418);
    expect(teapot.body.code).toBe('VALIDATION');
    expect(teapot.body.message).toBe('teapot');
  });

  it('G-13 unique, foreign-key and check violations are 409 CONFLICT with the same message and no Retry-After', () => {
    const unique = runFilter({ code: '23505' });
    expect(unique.status).toBe(409);
    expect(unique.body).toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
      message: 'A record with the same unique value already exists.',
      requestId: 'req-test',
    });
    expect(unique.headers['Retry-After']).toBeUndefined();

    const fk = runFilter({ code: '23503' });
    expect(fk.body).toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
      message: 'This record is referenced by, or references, other data.',
    });

    const check = runFilter({ code: '23514' });
    expect(check.body).toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
      message: 'The change violates a data integrity rule and was not saved.',
    });

    const prismaUnique = runFilter({ code: 'P2002' });
    expect(prismaUnique.body.code).toBe('CONFLICT');
  });

  it('G-13 the filter honors an explicit code carried in the exception response', () => {
    const r = runFilter(
      new ConflictException({ message: 'same text', code: 'CONFLICT' }),
    );
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
      message: 'same text',
      requestId: 'req-test',
    });
  });

  it('G-13 forbidden, not found and unexpected errors map to FORBIDDEN, NOT_FOUND and INTERNAL', () => {
    expect(runFilter(new ForbiddenException('no')).body.code).toBe('FORBIDDEN');
    expect(runFilter(new NotFoundException('missing')).body.code).toBe(
      'NOT_FOUND',
    );
    const internal = runFilter(new Error('secret'));
    expect(internal.status).toBe(500);
    expect(internal.body).toMatchObject({
      statusCode: 500,
      code: 'INTERNAL',
      message: 'Internal server error',
      requestId: 'req-test',
    });
    expect(JSON.stringify(internal.body)).not.toContain('secret');
  });
});
