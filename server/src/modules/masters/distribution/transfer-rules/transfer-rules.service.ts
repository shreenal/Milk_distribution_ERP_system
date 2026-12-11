import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { DistributorRepository } from '../distributors/distributor.repository.js';

import { CreateTransferRuleDto } from './dto/create-transfer-rule.dto.js';
import { UpdateTransferRuleDto } from './dto/update-transfer-rule.dto.js';
import { TransferRulesRepository } from './transfer-rules.repository.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class TransferRulesService {
  constructor(
    private readonly transferRulesRepository: TransferRulesRepository,
    private readonly distributorRepository: DistributorRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.transferRulesRepository.findAll();
  }

  findActive() {
    return this.transferRulesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const transferRule = await this.transferRulesRepository.findById(id, db);

    if (!transferRule) {
      throw new NotFoundException('Transfer rule not found.');
    }

    return transferRule;
  }

  async create(dto: CreateTransferRuleDto) {
    await this.validateReferences(dto);

    if (dto.supplier_distributor_id === dto.owner_distributor_id) {
      throw new ConflictException(
        'Supplier distributor and owner distributor cannot be the same.',
      );
    }

    const duplicate = await this.transferRulesRepository.findDuplicate(
      dto.supplier_distributor_id,
      dto.owner_distributor_id,
    );

    if (duplicate) {
      throw new ConflictException('Transfer rule already exists.');
    }

    return this.transferRulesRepository.create(dto);
  }

  async update(id: number, dto: UpdateTransferRuleDto) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      const data = {
        supplier_distributor_id:
          dto.supplier_distributor_id ?? existing.supplier_distributor_id,
        owner_distributor_id:
          dto.owner_distributor_id ?? existing.owner_distributor_id,
      };

      await this.validateReferences(data, tx);

      if (data.supplier_distributor_id === data.owner_distributor_id) {
        throw new ConflictException(
          'Supplier distributor and owner distributor cannot be the same.',
        );
      }

      const duplicate = await this.transferRulesRepository.findDuplicate(
        data.supplier_distributor_id,
        data.owner_distributor_id,
        tx,
      );

      if (duplicate && duplicate.id !== id) {
        throw new ConflictException('Transfer rule already exists.');
      }

      // PA-8.3: a rule that unfinished papers still need cannot stop counting,
      // or re-finalizing them (and, through PA-8.2, every later day) becomes impossible.
      const pairChanged =
        data.supplier_distributor_id !== existing.supplier_distributor_id ||
        data.owner_distributor_id !== existing.owner_distributor_id;
      if (existing.is_active && (dto.is_active === false || pairChanged)) {
        await this.assertNotNeeded(existing, tx);
      }

      return this.transferRulesRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);
      if (existing.is_active) await this.assertNotNeeded(existing, tx);
      return this.transferRulesRepository.delete(id, tx);
    });
  }

  private async assertNotNeeded(
    rule: { supplier_distributor_id: number; owner_distributor_id: number },
    db: PrismaOrTransaction,
  ) {
    const lines = await this.transferRulesRepository.countOpenUsage(
      rule.supplier_distributor_id,
      rule.owner_distributor_id,
      db,
    );
    if (lines > 0) {
      throw new ConflictException(
        `${lines} delivered order line(s) on papers that are not FINALIZED need this transfer rule. Finalize those papers first, then change the rule.`,
      );
    }
  }

  private async validateReferences(
    data: {
      supplier_distributor_id: number;
      owner_distributor_id: number;
    },
    db?: PrismaOrTransaction,
  ) {
    const supplier = await this.distributorRepository.findById(
      data.supplier_distributor_id,
      db,
    );

    if (!supplier) {
      throw new NotFoundException('Supplier distributor not found.');
    }

    const owner = await this.distributorRepository.findById(
      data.owner_distributor_id,
      db,
    );

    if (!owner) {
      throw new NotFoundException('Owner distributor not found.');
    }
  }
}
