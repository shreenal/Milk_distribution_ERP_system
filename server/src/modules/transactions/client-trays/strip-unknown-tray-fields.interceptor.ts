import { createStripUnknownFieldsInterceptor } from '../../../common/http/strip-unknown-fields.interceptor.js';

/**
 * Decision 20: unknown properties on the tray save request are dropped
 * instead of failing the request.
 *
 * The app-wide ValidationPipe uses forbidNonWhitelisted (Orders relies on
 * that, OD-5.5), and a global pipe cannot be relaxed for one route. This
 * interceptor runs BEFORE pipes, so it removes the unknown keys first and
 * leaves every other route untouched.
 */
export const StripUnknownTrayFieldsInterceptor =
  createStripUnknownFieldsInterceptor(
    ['entries', 'expectedUpdatedAt'],
    ['clientId', 'trayTypeId', 'category', 'returned'],
  );
