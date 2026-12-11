import { ArgumentMetadata, ValidationPipe } from '@nestjs/common';

const PRIMITIVES: unknown[] = [String, Number, Boolean];

/**
 * The app-wide ValidationPipe, except that a primitive URL parameter is passed
 * through untouched. With transform:true the stock pipe converts a
 * `@Param('id') id: number` with `+value` BEFORE a parameter-level pipe runs,
 * so "1.0", "1e3" and "0x10" reached ParseIdPipe as 1, 1000 and 16 (OD-4.3,
 * PA-5.6). Body and query DTOs are unaffected.
 */
export class StrictParamValidationPipe extends ValidationPipe {
  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    if (metadata.type === 'param' && PRIMITIVES.includes(metadata.metatype)) {
      return value;
    }
    return super.transform(value, metadata);
  }
}
