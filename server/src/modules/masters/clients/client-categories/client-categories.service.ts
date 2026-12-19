import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupplyCategory } from '../../../../generated/prisma/client.js';

import { ClientsRepository } from '../clients/clients.repository.js';

import { CreateClientCategoryDto } from './dto/create-client-category.dto.js';
import { ClientCategoriesRepository } from './client-categories.repository.js';
import { UpdateClientCategoryDto } from './dto/update-client-category.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { recordChange } from '../../../../common/audit/change-audit.js';
@Injectable()
export class ClientCategoriesService {
  constructor(
    private readonly clientCategoriesRepository: ClientCategoriesRepository,
    private readonly clientsRepository: ClientsRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.clientCategoriesRepository.findAll();
  }

  async findByClient(clientId: number) {
    const client = await this.clientsRepository.findById(clientId);

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return this.clientCategoriesRepository.findByClient(clientId);
  }

  async create(dto: CreateClientCategoryDto, actorId: number | null = null) {
    const client = await this.clientsRepository.findById(dto.client_id);
    if (!client) {
      throw new NotFoundException('Client not found');
    }

    // OD-10.12: the supplier checks and the write are one transaction, so a
    // concurrent rule / distributor deactivation cannot slip between them.
    return runSerializableTransaction(this.prisma, async (tx) => {
      await this.validateSupplier(
        dto.supplier_distributor_id,
        dto.category,
        tx,
      );

      const existingCategory = await this.clientCategoriesRepository.findOne(
        dto.client_id,
        dto.category,
        tx,
      );
      if (existingCategory) {
        throw new ConflictException('Client category already exists');
      }

      const created = await this.clientCategoriesRepository.create(dto, tx);
      // D2: supplier changes are audited.
      await recordChange(tx, {
        entity: 'master_client_category',
        entityId: dto.client_id,
        action: 'CLIENT_SUPPLIER_CHANGED',
        userId: actorId,
        details: {
          clientId: dto.client_id,
          category: dto.category,
          supplierDistributorId: {
            from: null,
            to: dto.supplier_distributor_id,
          },
        },
      });
      return created;
    });
  }

  async update(
    clientId: number,
    category: SupplyCategory,
    dto: UpdateClientCategoryDto,
    actorId: number | null = null,
  ) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existingCategory = await this.clientCategoriesRepository.findOne(
        clientId,
        category,
        tx,
      );
      if (!existingCategory) {
        throw new NotFoundException('Client category not found');
      }

      await this.validateSupplier(dto.supplier_distributor_id, category, tx);

      // E5: the same open-paper check that delete has, so a supplier cannot
      // change while an unfinished paper still has lines or collections of it.
      if (
        existingCategory.supplier_distributor_id !==
          dto.supplier_distributor_id &&
        (await this.clientCategoriesRepository.hasOpenCategoryActivity(
          clientId,
          category,
          tx,
        ))
      ) {
        throw new ConflictException(
          'This client has orders or collections of this category in a paper that is not FINALIZED. Finalize those papers first, then change the supplier.',
        );
      }

      const updated = await this.clientCategoriesRepository.update(
        clientId,
        category,
        dto,
        tx,
      );
      if (
        existingCategory.supplier_distributor_id !== dto.supplier_distributor_id
      ) {
        await recordChange(tx, {
          entity: 'master_client_category',
          entityId: clientId,
          action: 'CLIENT_SUPPLIER_CHANGED',
          userId: actorId,
          details: {
            clientId,
            category,
            supplierDistributorId: {
              from: existingCategory.supplier_distributor_id,
              to: dto.supplier_distributor_id,
            },
          },
        });
      }
      return updated;
    });
  }

  private async validateSupplier(
    supplierDistributorId: number,
    category: SupplyCategory,
    db: PrismaOrTransaction,
  ) {
    const distributor =
      await this.clientCategoriesRepository.findDistributorById(
        supplierDistributorId,
        db,
      );

    if (!distributor || !distributor.is_active) {
      throw new BadRequestException(
        `Distributor ${supplierDistributorId} is not active or does not exist`,
      );
    }

    const hasRule =
      await this.clientCategoriesRepository.hasActiveProcurementRuleForCategory(
        supplierDistributorId,
        category,
        db,
      );

    if (!hasRule) {
      throw new BadRequestException(
        `Distributor ${supplierDistributorId} has no active procurement rule for category ${category}`,
      );
    }
  }

  async delete(
    clientId: number,
    category: SupplyCategory,
    actorId: number | null = null,
  ) {
    // OD-10.12: the guard and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existingCategory = await this.clientCategoriesRepository.findOne(
        clientId,
        category,
        tx,
      );

      if (!existingCategory) {
        throw new NotFoundException('Client category not found');
      }

      if (
        await this.clientCategoriesRepository.hasOpenCategoryActivity(
          clientId,
          category,
          tx,
        )
      ) {
        throw new ConflictException(
          'This client has orders or collections of this category in a paper that is not FINALIZED. Finalize those papers first, then remove the category.',
        );
      }

      const deleted = await this.clientCategoriesRepository.delete(
        clientId,
        category,
        tx,
      );
      await recordChange(tx, {
        entity: 'master_client_category',
        entityId: clientId,
        action: 'CLIENT_SUPPLIER_CHANGED',
        userId: actorId,
        details: {
          clientId,
          category,
          supplierDistributorId: {
            from: existingCategory.supplier_distributor_id,
            to: null,
          },
        },
      });
      return deleted;
    });
  }
}
