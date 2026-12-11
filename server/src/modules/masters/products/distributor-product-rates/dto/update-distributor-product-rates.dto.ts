import { OmitType, PartialType } from '@nestjs/swagger';

import { CreateDistributorProductRatesDto } from './create-distributor-product-rates.dto.js';

// OD-10.8: a rate row never moves to another product link (see the client rate DTO).
export class UpdateDistributorProductRatesDto extends PartialType(
  OmitType(CreateDistributorProductRatesDto, ['product_link_id'] as const),
) {}
