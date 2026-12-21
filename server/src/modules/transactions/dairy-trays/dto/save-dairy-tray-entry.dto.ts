import { IsEnum } from 'class-validator';
import { DeliverySession } from '../../../../generated/prisma/client.js';
import { MAX_RETURNED_TRAYS } from '../dairy-trays.constants.js';
import {
  EntityId,
  NoteCount,
} from '../../../../common/dto/save-field.decorators.js';

export class SaveDairyTrayEntryDto {
  // Ids are bounded so an oversized id is a 400, never a database overflow.
  @EntityId()
  vehicleId!: number;

  @EntityId()
  trayTypeId!: number;

  @IsEnum(DeliverySession)
  deliverySession!: DeliverySession;

  // B8: blank or null means 0, the same as an explicit 0. Omitted still fails.
  @NoteCount(MAX_RETURNED_TRAYS)
  returned!: number;
}
