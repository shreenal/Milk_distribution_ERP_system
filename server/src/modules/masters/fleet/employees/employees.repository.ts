import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

@Injectable()
export class EmployeesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.master_employee.findMany({
      orderBy: {
        name: 'asc',
      },
    });
  }

  findActive() {
    return this.prisma.master_employee.findMany({
      where: {
        is_active: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_employee.findUnique({
      where: {
        id,
      },
    });
  }

  /** Case-insensitive: 'Asha' and 'asha' are the same employee. */
  findByName(name: string, db: PrismaOrTransaction = this.prisma) {
    return db.master_employee.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
  }

  create(dto: CreateEmployeeDto) {
    return this.prisma.master_employee.create({
      data: dto,
    });
  }

  update(
    id: number,
    dto: UpdateEmployeeDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_employee.update({
      where: {
        id,
      },
      data: dto,
    });
  }

  delete(id: number) {
    return this.prisma.master_employee.delete({
      where: {
        id,
      },
    });
  }

  // HI-1: the name is printed on every historical direct collection.
  countUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.cash_direct_collection.count({ where: { employee_id: id } });
  }
}
