import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateVehicleDto } from './dto/create-vehicle.dto.js';
import { UpdateVehicleDto } from './dto/update-vehicle.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

@Injectable()
export class VehiclesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.master_vehicle.findMany({
      orderBy: {
        vehicle_number: 'asc',
      },
    });
  }

  findActive() {
    return this.prisma.master_vehicle.findMany({
      where: {
        is_active: true,
      },
      orderBy: {
        vehicle_number: 'asc',
      },
    });
  }

  findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_vehicle.findUnique({
      where: {
        id,
      },
    });
  }

  /** Case-insensitive: 'MH04AB1234' and 'mh04ab1234' are the same vehicle. */
  findByVehicleNumber(
    vehicleNumber: string,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_vehicle.findFirst({
      where: { vehicle_number: { equals: vehicleNumber, mode: 'insensitive' } },
    });
  }

  create(dto: CreateVehicleDto) {
    return this.prisma.master_vehicle.create({
      data: dto,
    });
  }

  update(
    id: number,
    dto: UpdateVehicleDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_vehicle.update({
      where: {
        id,
      },
      data: dto,
    });
  }

  delete(id: number) {
    return this.prisma.master_vehicle.delete({
      where: {
        id,
      },
    });
  }

  async countAssignments(id: number) {
    const [groups, drivers] = await Promise.all([
      this.prisma.master_group.count({ where: { vehicle_id: id } }),
      this.prisma.master_driver.count({ where: { vehicle_id: id } }),
    ]);
    return groups + drivers;
  }

  // HI-1: name and number are printed on historical purchases and dairy-tray rows.
  async countTransactionUsage(
    id: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const where = { vehicle_id: id };
    const counts = await Promise.all([
      db.purchase_entry.count({ where }),
      db.vehicle_allocation.count({ where }),
      db.vehicle_allocation_anomaly.count({ where }),
      db.dairy_tray_transaction.count({ where }),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }
}
