import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreateVehicleDto } from './dto/create-vehicle.dto.js';
import { UpdateVehicleDto } from './dto/update-vehicle.dto.js';
import { VehiclesRepository } from './vehicles.repository.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { recordChange } from '../../../../common/audit/change-audit.js';

@Injectable()
export class VehiclesService {
  constructor(
    private readonly vehiclesRepository: VehiclesRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.vehiclesRepository.findAll();
  }

  findActive() {
    return this.vehiclesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const vehicle = await this.vehiclesRepository.findById(id, db);

    if (!vehicle) {
      throw new NotFoundException('Vehicle not found.');
    }

    return vehicle;
  }

  async create(dto: CreateVehicleDto) {
    const existingVehicle = await this.vehiclesRepository.findByVehicleNumber(
      dto.vehicle_number,
    );

    if (existingVehicle) {
      throw new ConflictException('Vehicle with this number already exists.');
    }

    return this.vehiclesRepository.create(dto);
  }

  async update(
    id: number,
    dto: UpdateVehicleDto,
    actorId: number | null = null,
  ) {
    // HI-1 / OD-10.12: guard and write in one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const vehicle = await this.findById(id, tx);

      const identityChange =
        (dto.vehicle_number !== undefined &&
          dto.vehicle_number !== vehicle.vehicle_number) ||
        (dto.vehicle_name !== undefined &&
          dto.vehicle_name !== vehicle.vehicle_name);
      if (
        identityChange &&
        (await this.vehiclesRepository.countTransactionUsage(id, tx)) > 0
      ) {
        throw new ConflictException(
          'Vehicle name and number cannot change once the vehicle appears in allocations, purchases or dairy tray ledgers. Create a new vehicle and deactivate this one instead.',
        );
      }

      const vehicleNumber = dto.vehicle_number ?? vehicle.vehicle_number;
      const existingVehicle = await this.vehiclesRepository.findByVehicleNumber(
        vehicleNumber,
        tx,
      );

      if (existingVehicle && existingVehicle.id !== id) {
        throw new ConflictException('Vehicle with this number already exists.');
      }

      const updated = await this.vehiclesRepository.update(id, dto, tx);
      // D2: audit vehicle identity changes.
      if (identityChange) {
        await recordChange(tx, {
          entity: 'master_vehicle',
          entityId: id,
          action: 'VEHICLE_IDENTITY_CHANGED',
          userId: actorId,
          details: {
            vehicleNumber: {
              from: vehicle.vehicle_number,
              to: vehicleNumber,
            },
            vehicleName: {
              from: vehicle.vehicle_name,
              to: dto.vehicle_name ?? vehicle.vehicle_name,
            },
          },
        });
      }
      return updated;
    });
  }

  async delete(id: number) {
    await this.findById(id);
    if ((await this.vehiclesRepository.countAssignments(id)) > 0) {
      throw new ConflictException(
        'Vehicle is assigned to groups or drivers. Reassign them or deactivate the vehicle.',
      );
    }
    return this.vehiclesRepository.delete(id);
  }
}
