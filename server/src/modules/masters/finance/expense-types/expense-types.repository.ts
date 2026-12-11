import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CreateExpenseTypeDto } from './dto/create-expense-type.dto.js';
import { UpdateExpenseTypeDto } from './dto/update-expense-type.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

@Injectable()
export class ExpenseTypesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.master_expense_type.findMany({
      orderBy: {
        name: 'asc',
      },
    });
  }

  async findActive() {
    return this.prisma.master_expense_type.findMany({
      where: {
        is_active: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_expense_type.findUnique({
      where: { id },
    });
  }

  /** Case-insensitive: 'Fuel' and 'fuel' are the same expense type. */
  async findByName(name: string, db: PrismaOrTransaction = this.prisma) {
    return db.master_expense_type.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
  }

  async create(dto: CreateExpenseTypeDto) {
    return this.prisma.master_expense_type.create({
      data: dto,
    });
  }

  async update(
    id: number,
    dto: UpdateExpenseTypeDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_expense_type.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: number) {
    return this.prisma.master_expense_type.delete({
      where: { id },
    });
  }

  // HI-1: the name is printed on every historical route-expense row.
  countUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.cash_route_expense.count({ where: { expense_type_id: id } });
  }
}
