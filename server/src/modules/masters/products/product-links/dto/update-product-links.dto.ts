// import { PartialType } from '@nestjs/swagger';

// import { CreateProductLinksDto } from './create-product-links.dto.js';

// export class UpdateProductLinksDto extends PartialType(CreateProductLinksDto) {}
import { IsBoolean } from 'class-validator';

// OD-8.9: a link's distributor and product never change after creation.
// Only is_active may change. Because the global ValidationPipe uses
// forbidNonWhitelisted, distributor_id / product_id are rejected with 400.
export class UpdateProductLinksDto {
  @IsBoolean()
  is_active!: boolean;
}
