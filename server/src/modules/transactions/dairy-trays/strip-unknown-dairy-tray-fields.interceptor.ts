import { createStripUnknownFieldsInterceptor } from '../../../common/http/strip-unknown-fields.interceptor.js';

/**
 * DT-4.5: unknown properties on the dairy tray save request are dropped
 * instead of failing the request (same behavior as Client Trays CT-4.5).
 *
 * The app-wide ValidationPipe uses forbidNonWhitelisted, and a global pipe
 * cannot be relaxed for one route. This interceptor runs BEFORE pipes, so it
 * removes the unknown keys first and leaves every other route untouched.
 */
export const StripUnknownDairyTrayFieldsInterceptor =
  createStripUnknownFieldsInterceptor(
    ['entries', 'expectedUpdatedAt'],
    ['vehicleId', 'trayTypeId', 'deliverySession', 'returned'],
  );
