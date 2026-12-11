// expected-status.dto.ts   (PA-11.8)
import { IsEnum, IsOptional } from 'class-validator';
import { OrderPaperStatus } from '../../../../generated/prisma/client.js';

export class ExpectedStatusDto {
  @IsOptional()
  @IsEnum(OrderPaperStatus)
  expectedStatus?: OrderPaperStatus;
}
