import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  mixin,
  type Type,
} from '@nestjs/common';
import { Observable } from 'rxjs';

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const pick = (source: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(
    keys.filter((k) => k in source).map((k) => [k, source[k]]),
  );

export function stripUnknownFields(
  request: { body?: unknown },
  requestKeys: string[],
  entryKeys: string[],
): void {
  if (!isPlainObject(request.body)) return;

  const body = pick(request.body, requestKeys);

  if (Array.isArray(body.entries)) {
    body.entries = body.entries.map((entry: unknown) =>
      isPlainObject(entry) ? pick(entry, entryKeys) : entry,
    );
  }

  request.body = body;
}

/**
 * Builds a request-body interceptor that drops unknown keys before the global
 * ValidationPipe runs. Modules keep their own exported class name.
 */
export function createStripUnknownFieldsInterceptor(
  requestKeys: string[],
  entryKeys: string[],
): Type<NestInterceptor> {
  @Injectable()
  class StripUnknownFieldsInterceptor implements NestInterceptor {
    intercept(
      context: ExecutionContext,
      next: CallHandler,
    ): Observable<unknown> {
      const request = context.switchToHttp().getRequest<{ body?: unknown }>();
      stripUnknownFields(request, requestKeys, entryKeys);
      return next.handle();
    }
  }

  return mixin(StripUnknownFieldsInterceptor);
}
