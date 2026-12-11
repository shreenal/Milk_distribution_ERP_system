import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CreateBankDto } from './dto/create-bank.dto.js';
import { UpdateBankDto } from './dto/update-bank.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

@Injectable()
export class BanksRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.master_bank.findMany({
      orderBy: {
        name: 'asc',
      },
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_bank.findUnique({
      where: { id },
    });
  }

  /** Case-insensitive: 'HDFC' and 'hdfc' are the same bank. */
  async findByName(name: string, db: PrismaOrTransaction = this.prisma) {
    return db.master_bank.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
  }

  async create(dto: CreateBankDto) {
    return this.prisma.master_bank.create({
      data: dto,
    });
  }

  async update(
    id: number,
    dto: UpdateBankDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_bank.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: number) {
    return this.prisma.master_bank.delete({
      where: { id },
    });
  }

  async findActive() {
    return this.prisma.master_bank.findMany({
      where: {
        is_active: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  // HI-1: the name is printed on every historical bank deposit.
  countUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.cash_bank_deposit.count({ where: { bank_id: id } });
  }
}
