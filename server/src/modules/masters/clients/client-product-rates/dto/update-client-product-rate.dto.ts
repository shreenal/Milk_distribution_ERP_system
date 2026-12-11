import { OmitType, PartialType } from '@nestjs/swagger';

import { CreateClientProductRateDto } from './create-client-product-rate.dto.js';

// OD-10.8: a rate row never moves to another client or product link. Because
// the global ValidationPipe uses forbidNonWhitelisted, sending either field is
// a 400. To correct a wrong pair, deactivate the row and create a new one.
export class UpdateClientProductRateDto extends PartialType(
  OmitType(CreateClientProductRateDto, [
    'client_id',
    'product_link_id',
  ] as const),
) {}
