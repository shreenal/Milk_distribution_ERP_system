import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BrandsRepository } from '../brands/brands.repository.js';
import { TrayTypesRepository } from './tray-types.repository.js';

import { CreateTrayTypeDto } from './dto/create-tray-type.dto.js';
import { UpdateTrayTypeDto } from './dto/update-tray-type.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class TrayTypesService {
  constructor(
    private readonly trayTypesRepository: TrayTypesRepository,
    private readonly brandsRepository: BrandsRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.trayTypesRepository.findAll();
  }

  async findActive() {
    return this.trayTypesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const trayType = await this.trayTypesRepository.findById(id, db);

    if (!trayType) {
      throw new NotFoundException(`Tray Type with ID ${id} not found.`);
    }

    return trayType;
  }

  async create(dto: CreateTrayTypeDto) {
    const brand = await this.brandsRepository.findById(dto.brand_id);

    if (!brand) {
      throw new NotFoundException(`Brand with ID ${dto.brand_id} not found.`);
    }

    const existingTrayType = await this.trayTypesRepository.findByBrandAndColor(
      dto.brand_id,
      dto.color,
    );

    if (existingTrayType) {
      throw new ConflictException(
        `Tray Type with color '${dto.color}' already exists for this brand.`,
      );
    }

    return this.trayTypesRepository.create(dto);
  }

  async update(id: number, dto: UpdateTrayTypeDto) {
    // OD-10.12: the usage guards and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      if (dto.is_active === false && existing.is_active) {
        const active = await this.trayTypesRepository.countActiveRules(id, tx);
        if (active > 0) {
          throw new ConflictException(
            `${active} active tray rule(s) still point to this tray type. Deactivate or repoint them first.`,
          );
        }
      }

      if (dto.brand_id !== undefined && dto.brand_id !== existing.brand_id) {
        const brand = await this.brandsRepository.findById(dto.brand_id, tx);
        if (!brand)
          throw new NotFoundException(
            `Brand with ID ${dto.brand_id} not found.`,
          );

        const [rules, usage] = await Promise.all([
          this.trayTypesRepository.countRules(id, tx),
          this.trayTypesRepository.countUsage(id, tx),
        ]);
        if (rules + usage > 0) {
          throw new ConflictException(
            'Brand cannot change while tray rules, orders, purchases or tray ledgers reference this tray type.',
          );
        }
      }

      // OD-10.15: the ledgers show this colour with no snapshot of their own.
      if (dto.color !== undefined && dto.color !== existing.color) {
        if ((await this.trayTypesRepository.countUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Colour cannot change once the tray type appears in orders, purchases or tray ledgers. Create a new tray type and deactivate this one instead.',
          );
        }
      }

      if (dto.brand_id !== undefined || dto.color !== undefined) {
        const duplicate = await this.trayTypesRepository.findByBrandAndColor(
          dto.brand_id ?? existing.brand_id,
          dto.color ?? existing.color,
          tx,
        );
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(
            `Tray Type with color '${dto.color ?? existing.color}' already exists for this brand.`,
          );
        }
      }

      return this.trayTypesRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);
    if ((await this.trayTypesRepository.countUsage(id)) > 0) {
      throw new ConflictException(
        'Tray type is referenced by historical orders or purchases',
      );
    }
    return this.trayTypesRepository.delete(id);
  }
}
