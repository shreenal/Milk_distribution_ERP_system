import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExpenseTypesRepository } from './expense-types.repository.js';
import { CreateExpenseTypeDto } from './dto/create-expense-type.dto.js';
import { UpdateExpenseTypeDto } from './dto/update-expense-type.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class ExpenseTypesService {
  constructor(
    private readonly expenseTypesRepository: ExpenseTypesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.expenseTypesRepository.findAll();
  }

  async findActive() {
    return this.expenseTypesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const expenseType = await this.expenseTypesRepository.findById(id, db);

    if (!expenseType) {
      throw new NotFoundException(`Expense Type with ID ${id} not found.`);
    }

    return expenseType;
  }

  async create(dto: CreateExpenseTypeDto) {
    const existingExpenseType = await this.expenseTypesRepository.findByName(
      dto.name,
    );

    if (existingExpenseType) {
      throw new ConflictException(`Expense Type '${dto.name}' already exists.`);
    }

    return this.expenseTypesRepository.create(dto);
  }

  async update(id: number, dto: UpdateExpenseTypeDto) {
    // HI-1 / OD-10.12: the usage guard and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      if (dto.name && dto.name !== existing.name) {
        if ((await this.expenseTypesRepository.countUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Expense type name cannot change once it appears in route expenses. Create a new expense type and deactivate this one instead.',
          );
        }
        const duplicate = await this.expenseTypesRepository.findByName(
          dto.name,
          tx,
        );
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(
            `Expense Type '${dto.name}' already exists.`,
          );
        }
      }

      return this.expenseTypesRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);

    return this.expenseTypesRepository.delete(id);
  }
}
