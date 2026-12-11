import { IsEnum, Matches } from 'class-validator';
import { SupplyCategory } from '../../../../generated/prisma/client.js';

export class ClientStatementQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'from must be in YYYY-MM-DD format',
  })
  from!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'to must be in YYYY-MM-DD format',
  })
  to!: string;

  @IsEnum(SupplyCategory)
  category!: SupplyCategory;
}
