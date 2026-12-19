import { Transform } from 'class-transformer';
import { IsEnum, IsInt, Max, Min } from 'class-validator';
import { DeliverySession } from '../../../../generated/prisma/client.js';
import { MAX_RETURNED_TRAYS } from '../dairy-trays.constants.js';

export class SaveDairyTrayEntryDto {
  // Ids are bounded so an oversized id is a 400, never a database overflow.
  @IsInt()
  @Min(1)
  @Max(2147483647)
  vehicleId!: number;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  trayTypeId!: number;

  @IsEnum(DeliverySession)
  deliverySession!: DeliverySession;

  // B8: blank or null means 0, the same as an explicit 0. Omitted still fails.
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value === null ? 0 : value,
  )
  @IsInt()
  @Min(0)
  @Max(MAX_RETURNED_TRAYS)
  returned!: number;
}
