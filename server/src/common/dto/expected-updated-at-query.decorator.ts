import { BadRequestException, createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export const QUERY_EXPECTED_UPDATED_AT_REQUIRED_MESSAGE =
  'expectedUpdatedAt is required. Send the last itemsUpdatedAt, or the literal "null" if the sheet has never been saved.';

/**
 * G-1 / OD-12.7: DELETE sends the token in the query string. Omitted or blank
 * is 400 with the module's message; the literal text "null" is explicit null;
 * any other value is left to the service parser (ISO-8601 check and compare
 * keep their existing order inside the transaction).
 */
export const ExpectedUpdatedAtQuery = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | null => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const raw = request.query.expectedUpdatedAt;

    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== 'string' || value === '') {
      throw new BadRequestException(QUERY_EXPECTED_UPDATED_AT_REQUIRED_MESSAGE);
    }

    return value === 'null' ? null : value;
  },
);
