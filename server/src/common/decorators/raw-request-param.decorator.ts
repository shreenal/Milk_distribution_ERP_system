import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/**
 * The raw value of a route parameter or query field, exactly as it was in the URL (typed `unknown`: depending on the
 * installed @types/express a value can also be a string[]; the pipes passed to the decorator reject anything that is not
 * a plain integer string with a 400).
 *
 * Why this exists: the stock global `ValidationPipe({ transform: true })` used to convert every `@Param()` / `@Query()`
 * whose declared type is `number` with `+value` BEFORE a parameter-level pipe ran, so `"1.0"`, `"1e3"` and `"0x10"`
 * were accepted (PA-5.6). URL params are now protected for every module by `StrictParamValidationPipe`; this decorator
 * stays for Paper (and for query fields, which that pipe does not cover): a custom parameter decorator is never
 * transformed, so the pipes passed here see the untouched string.
 */
export const RawParam = createParamDecorator(
  (name: string, ctx: ExecutionContext): unknown =>
    ctx.switchToHttp().getRequest<Request>().params[name],
);

export const RawQuery = createParamDecorator(
  (name: string, ctx: ExecutionContext): unknown =>
    ctx.switchToHttp().getRequest<Request>().query[name],
);
