import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { TRANSACTION_TIMED_OUT_MESSAGE } from '../transactions/transaction.constants.js';
import {
  isCheckViolation,
  isForeignKeyViolation,
  isSerializationFailure,
  isTransactionTimeout,
  isUniqueViolation,
} from '../transactions/db-errors.js';
/**
 * FIX M10 (production review): there was no global exception filter —
 * anything that wasn't an explicit HttpException fell through to Nest's
 * default handler with no structured logging and no correlation id, making
 * production incidents hard to trace back to a specific request. This
 * catches everything, logs it once with a consistent shape (including the
 * request id from RequestIdMiddleware), and returns a consistent JSON error
 * body without leaking internal error details for unexpected (non-Http)
 * exceptions.
 */

const SERIALIZATION_CONFLICT_MESSAGE =
  'Your request conflicted with another update and could not be completed. Please retry.';

// PA-11.9 / G-13: 409s that mean "nothing was saved, try again".
// G-13 (D2): CONFLICT is any other 409: unique, foreign-key or check violation.
export type ErrorCode =
  | 'STALE'
  | 'TIMEOUT'
  | 'SERIALIZATION'
  | 'RETURN_CONFLICT'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INTERNAL';

const ERROR_CODES: readonly ErrorCode[] = [
  'STALE',
  'TIMEOUT',
  'SERIALIZATION',
  'RETURN_CONFLICT',
  'CONFLICT',
  'RATE_LIMITED',
  'VALIDATION',
  'NOT_FOUND',
  'FORBIDDEN',
  'INTERNAL',
];

function explicitCode(body: unknown): ErrorCode | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const code = (body as { code?: unknown }).code;
  return typeof code === 'string' &&
    (ERROR_CODES as readonly string[]).includes(code)
    ? (code as ErrorCode)
    : undefined;
}

function constraintConflict(message: string): ConflictException {
  return new ConflictException({ message, code: 'CONFLICT' });
}

function bodyMessage(body: unknown): string | undefined {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object') {
    const m = (body as { message?: unknown }).message;
    if (typeof m === 'string') return m;
    if (Array.isArray(m) && typeof m[0] === 'string') return m[0];
  }
  return undefined;
}

function resolveErrorCode(
  status: number,
  message: string | undefined,
  rawException: unknown,
): ErrorCode {
  if (status === 400) return 'VALIDATION';
  if (status === 401 || status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  // D3 / G-13: throttler 429 gets its own code; other unmapped 4xx stay VALIDATION.
  if (status === 429) return 'RATE_LIMITED';
  if (status === 409) {
    if (
      message === TRANSACTION_TIMED_OUT_MESSAGE ||
      isTransactionTimeout(rawException)
    ) {
      return 'TIMEOUT';
    }
    if (
      message === SERIALIZATION_CONFLICT_MESSAGE ||
      isSerializationFailure(rawException)
    ) {
      return 'SERIALIZATION';
    }
    return 'STALE';
  }
  if (status >= 500) return 'INTERNAL';
  return 'VALIDATION';
}

function mapPrismaError(e: unknown): HttpException | null {
  // HI-6: raw SQL ($executeRaw / $queryRaw) surfaces constraint failures as
  // P2010 / driver errors, not P2002 / P2003. Map them by SQLSTATE first.
  if (isUniqueViolation(e)) {
    return constraintConflict(
      'A record with the same unique value already exists.',
    );
  }
  if (isForeignKeyViolation(e)) {
    return constraintConflict(
      'This record is referenced by, or references, other data.',
    );
  }
  if (isCheckViolation(e)) {
    return constraintConflict(
      'The change violates a data integrity rule and was not saved.',
    );
  }
  if (isSerializationFailure(e)) {
    return new ConflictException(SERIALIZATION_CONFLICT_MESSAGE);
  }
  const code = (e as { code?: unknown } | null)?.code;
  switch (code) {
    case 'P2002':
      return constraintConflict(
        'A record with the same unique value already exists.',
      );
    case 'P2003':
      return constraintConflict(
        'This record is referenced by, or references, other data.',
      );
    case 'P2025':
      return new NotFoundException('Record not found.');
    case 'P2028':
      return new ConflictException(
        'The request took too long and nothing was saved. Please retry.',
      );
    case 'P2034':
      return new ConflictException(SERIALIZATION_CONFLICT_MESSAGE);
    default:
      return null;
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(rawException: unknown, host: ArgumentsHost): void {
    const exception = mapPrismaError(rawException) ?? rawException;
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();

    const requestId = request.requestId ?? 'unknown';

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const httpResponseBody = isHttpException
      ? exception.getResponse()
      : undefined;

    const message = isHttpException
      ? exception.message
      : 'An unexpected error occurred';
    const resolvedMessage = bodyMessage(httpResponseBody) ?? message;
    const code =
      explicitCode(httpResponseBody) ??
      resolveErrorCode(status, resolvedMessage, rawException);

    const logPayload = {
      requestId,
      method: request.method,
      path: request.url,
      status,
      message,
    };

    if (status >= 500) {
      this.logger.error(
        JSON.stringify(logPayload),
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(JSON.stringify(logPayload));
    }

    // G-13: every error body always carries statusCode, code, message and
    // (when present) details. requestId stays where it exists now. Existing
    // message text and object bodies are preserved; this is additive.
    let body: Record<string, unknown>;
    if (isHttpException && typeof httpResponseBody === 'object') {
      const objectBody = httpResponseBody as Record<string, unknown>;
      body = {
        ...objectBody,
        statusCode: objectBody.statusCode ?? status,
        code,
        message:
          objectBody.message === undefined
            ? status === 500
              ? 'Internal server error'
              : message
            : objectBody.message,
        requestId,
      };
    } else {
      body = {
        statusCode: status,
        code,
        message: status === 500 ? 'Internal server error' : message,
        requestId,
      };
    }

    // Retry-After keys on code, not message text (G-13).
    if (status === 409 && (code === 'TIMEOUT' || code === 'SERIALIZATION')) {
      response.setHeader('Retry-After', '1');
    }

    response.status(status).json(body);
  }
}
