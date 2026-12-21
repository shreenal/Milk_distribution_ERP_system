import { applyDecorators } from '@nestjs/common';
import { Money2dp } from '../../../common/dto/save-field.decorators.js';
import { COLLECTION_AMOUNT } from './collections.constants.js';

/**
 * CD-5: one rule for every money amount in Collections.
 *  - null / "" => 0 (B8); omitted => 400
 *  - JSON number only, 0 .. COLLECTION_AMOUNT.MAX
 *  - at most 2 decimal places, rejected (never rounded) otherwise
 * The decimal check uses Decimal rather than class-validator's maxDecimalPlaces,
 * which throws on exponent-form numbers such as 1e-7.
 */
export const CollectionAmount = () =>
  applyDecorators(
    Money2dp({
      min: 0,
      max: COLLECTION_AMOUNT.MAX,
      maxDecimals: COLLECTION_AMOUNT.MAX_DECIMAL_PLACES,
      numberMessage: (a) => `${a.property} must be a number`,
      minMessage: (a) => `${a.property} cannot be negative`,
      maxMessage: (a) => `${a.property} cannot exceed ${COLLECTION_AMOUNT.MAX}`,
      decimalsMessage: (a) =>
        `${a?.property} must have at most ${COLLECTION_AMOUNT.MAX_DECIMAL_PLACES} decimal places`,
    }),
  );
