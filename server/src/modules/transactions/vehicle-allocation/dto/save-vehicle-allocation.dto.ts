import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import {
  DeliverySession,
  SupplyCategory,
} from '../../../../generated/prisma/client.js';
import { ExpectedUpdatedAt } from '../../../../common/dto/expected-updated-at.decorator.js';
import { VEHICLE_ALLOCATION_LIMITS } from '../vehicle-allocation.constants.js';
import {
  EntityId,
  Qty2dp,
  SaveArray,
} from '../../../../common/dto/save-field.decorators.js';

const QTY_MESSAGE = `allocatedQty must be a number with at most ${VEHICLE_ALLOCATION_LIMITS.QTY_DECIMAL_PLACES} decimal places`;

export class VehicleAllocationItemDto {
  @EntityId()
  vehicleId!: number;

  @EntityId()
  distributorId!: number;

  @IsEnum(SupplyCategory)
  category!: SupplyCategory;

  @EntityId()
  productId!: number;

  // VA-4.1: blank ("") and null mean 0 (the cell is cleared). Strings such as
  // "5", NaN, Infinity, negatives and more than 2 decimal places are rejected,
  // never rounded.
  @Qty2dp({
    max: VEHICLE_ALLOCATION_LIMITS.MAX_ALLOCATED_QTY,
    numberMessage: QTY_MESSAGE,
    decimalsMessage: QTY_MESSAGE,
  })
  allocatedQty!: number;
}

export class SaveVehicleAllocationDto {
  // Full snapshot (VA-5.1). An empty array is valid (VA-5.13).
  @SaveArray(() => VehicleAllocationItemDto, {
    max: VEHICLE_ALLOCATION_LIMITS.MAX_ENTRIES,
  })
  allocations!: VehicleAllocationItemDto[];

  @IsEnum(DeliverySession)
  session!: DeliverySession;

  // VA-9.2: mandatory. Only an explicit null is allowed, and only while no
  // allocation exists yet for this paper and session (no @IsOptional()).
  @ExpectedUpdatedAt()
  expectedUpdatedAt!: string | null;

  @IsOptional()
  @IsBoolean()
  confirmDeletions?: boolean;
}
