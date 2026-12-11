import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { EmployeesRepository } from './employees.repository.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class EmployeesService {
  constructor(
    private readonly employeesRepository: EmployeesRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.employeesRepository.findAll();
  }

  findActive() {
    return this.employeesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const employee = await this.employeesRepository.findById(id, db);

    if (!employee) {
      throw new NotFoundException('Employee not found.');
    }

    return employee;
  }

  async create(dto: CreateEmployeeDto) {
    const existingEmployee = await this.employeesRepository.findByName(
      dto.name,
    );

    if (existingEmployee) {
      throw new ConflictException('Employee with this name already exists.');
    }

    return this.employeesRepository.create(dto);
  }

  async update(id: number, dto: UpdateEmployeeDto) {
    // HI-1 / OD-10.12: guard and write in one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const employee = await this.findById(id, tx);
      if (dto.name !== undefined && dto.name !== employee.name) {
        if ((await this.employeesRepository.countUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Employee name cannot change once the employee appears in direct collections. Create a new employee and deactivate this one instead.',
          );
        }
      }

      const name = dto.name ?? employee.name;
      const existingEmployee = await this.employeesRepository.findByName(
        name,
        tx,
      );

      if (existingEmployee && existingEmployee.id !== id) {
        throw new ConflictException('Employee with this name already exists.');
      }

      return this.employeesRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);

    return this.employeesRepository.delete(id);
  }
}
