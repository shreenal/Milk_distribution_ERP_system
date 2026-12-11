import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BanksRepository } from './banks.repository.js';
import { CreateBankDto } from './dto/create-bank.dto.js';
import { UpdateBankDto } from './dto/update-bank.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class BanksService {
  constructor(
    private readonly banksRepository: BanksRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.banksRepository.findAll();
  }

  async findActive() {
    return this.banksRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const bank = await this.banksRepository.findById(id, db);

    if (!bank) {
      throw new NotFoundException(`Bank with ID ${id} not found.`);
    }

    return bank;
  }

  async create(dto: CreateBankDto) {
    const existingBank = await this.banksRepository.findByName(dto.name);

    if (existingBank) {
      throw new ConflictException(`Bank '${dto.name}' already exists.`);
    }

    return this.banksRepository.create(dto);
  }

  async update(id: number, dto: UpdateBankDto) {
    // HI-1 / OD-10.12: guard and write in one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      if (dto.name && dto.name !== existing.name) {
        if ((await this.banksRepository.countUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Bank name cannot change once it appears in bank deposits. Create a new bank and deactivate this one instead.',
          );
        }
        const duplicate = await this.banksRepository.findByName(dto.name, tx);
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(`Bank '${dto.name}' already exists.`);
        }
      }

      return this.banksRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);

    return this.banksRepository.delete(id);
  }
}
