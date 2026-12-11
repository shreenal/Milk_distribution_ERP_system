import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateDistributorDto } from './dto/create-distributor.dto.js';
import { UpdateDistributorDto } from './dto/update-distributor.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

@Injectable()
export class DistributorRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.master_distributor.findMany({
      orderBy: {
        name: 'asc',
      },
    });
  }

  findActive() {
    return this.prisma.master_distributor.findMany({
      where: {
        is_active: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_distributor.findUnique({
      where: {
        id,
      },
    });
  }

  findByName(name: string, db: PrismaOrTransaction = this.prisma) {
    return db.master_distributor.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
  }

  create(dto: CreateDistributorDto) {
    return this.prisma.master_distributor.create({
      data: dto,
    });
  }

  update(
    id: number,
    dto: UpdateDistributorDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_distributor.update({
      where: {
        id,
      },
      data: dto,
    });
  }

  delete(id: number) {
    return this.prisma.master_distributor.delete({
      where: {
        id,
      },
    });
  }

  countActiveClientCategories(
    id: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_client_category.count({
      where: {
        supplier_distributor_id: id,
        master_client: { is_active: true },
      },
    });
  }
}
