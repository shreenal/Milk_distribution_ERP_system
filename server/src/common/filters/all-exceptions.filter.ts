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

// PA-11.9: 409s that mean "nothing was saved, try again".
const RETRYABLE_CONFLICTS = new Set<string>([
  TRANSACTION_TIMED_OUT_MESSAGE,
  SERIALIZATION_CONFLICT_MESSAGE,
]);

function mapPrismaError(e: unknown): HttpException | null {
  // HI-6: raw SQL ($executeRaw / $queryRaw) surfaces constraint failures as
  // P2010 / driver errors, not P2002 / P2003. Map them by SQLSTATE first.
  if (isUniqueViolation(e)) {
    return new ConflictException(
      'A record with the same unique value already exists.',
    );
  }
  if (isForeignKeyViolation(e)) {
    return new ConflictException(
      'This record is referenced by, or references, other data.',
    );
  }
  if (isCheckViolation(e)) {
    return new ConflictException(
      'The change violates a data integrity rule and was not saved.',
    );
  }
  if (isSerializationFailure(e)) {
    return new ConflictException(SERIALIZATION_CONFLICT_MESSAGE);
  }
  const code = (e as { code?: unknown } | null)?.code;
  switch (code) {
    case 'P2002':
      return new ConflictException(
        'A record with the same unique value already exists.',
      );
    case 'P2003':
      return new ConflictException(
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

    const body =
      isHttpException && typeof httpResponseBody === 'object'
        ? { ...httpResponseBody, requestId }
        : {
            statusCode: status,
            message: status === 500 ? 'Internal server error' : message,
            requestId,
          };

    if (status === 409 && RETRYABLE_CONFLICTS.has(message)) {
      response.setHeader('Retry-After', '1');
    }

    response.status(status).json(body);
  }
}
