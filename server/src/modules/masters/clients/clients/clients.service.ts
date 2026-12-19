import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CLIENT_CODE_PREFIX, CLIENT_CODE_LENGTH } from './clients.constants.js';

import { DistributorRepository } from '../../distribution/distributors/distributor.repository.js';
import { GroupsRepository } from '../groups/groups.repository.js';

import { CreateClientDto } from './dto/create-client.dto.js';
import { UpdateClientDto } from './dto/update-client.dto.js';
import { ClientsRepository } from './clients.repository.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { recordChange } from '../../../../common/audit/change-audit.js';

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clientsRepository: ClientsRepository,
    private readonly groupsRepository: GroupsRepository,
    private readonly distributorRepository: DistributorRepository,
  ) {}

  findAll() {
    return this.clientsRepository.findAll();
  }

  findActive() {
    return this.clientsRepository.findActive();
  }

  async findById(id: number) {
    const client = await this.clientsRepository.findById(id);

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return client;
  }

  async create(dto: CreateClientDto) {
    const deliveryGroup = await this.groupsRepository.findById(
      dto.delivery_group_id,
    );

    if (!deliveryGroup) {
      throw new NotFoundException('Delivery group not found');
    }

    const distributor = await this.distributorRepository.findById(
      dto.owner_distributor_id,
    );

    if (!distributor) {
      throw new NotFoundException('Distributor not found');
    }

    return this.clientsRepository.createWithCode(
      dto,
      (id) =>
        `${CLIENT_CODE_PREFIX}${id.toString().padStart(CLIENT_CODE_LENGTH, '0')}`,
    );
  }

  async update(
    id: number,
    dto: UpdateClientDto,
    actorId: number | null = null,
  ) {
    await this.findById(id);

    if (dto.delivery_group_id !== undefined) {
      const deliveryGroup = await this.groupsRepository.findById(
        dto.delivery_group_id,
      );

      if (!deliveryGroup) {
        throw new NotFoundException('Delivery group not found');
      }
    }

    if (dto.owner_distributor_id !== undefined) {
      const distributor = await this.distributorRepository.findById(
        dto.owner_distributor_id,
      );

      if (!distributor) {
        throw new NotFoundException('Distributor not found');
      }
    }

    // D2 / F-09: the update and every sensitive-change audit row commit in
    // the same serializable transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const current = await this.clientsRepository.findById(id, tx);
      if (!current) throw new NotFoundException('Client not found');

      const groupChanging =
        dto.delivery_group_id !== undefined &&
        dto.delivery_group_id !== current.delivery_group_id;

      if (!groupChanging) {
        const updated = await this.clientsRepository.update(id, dto, tx);
        if (
          dto.owner_distributor_id !== undefined &&
          dto.owner_distributor_id !== current.owner_distributor_id
        ) {
          await recordChange(tx, {
            entity: 'master_client',
            entityId: id,
            action: 'CLIENT_OWNER_CHANGED',
            userId: actorId,
            details: {
              ownerDistributorId: {
                from: current.owner_distributor_id,
                to: dto.owner_distributor_id,
              },
            },
          });
        }
        return updated;
      }

      if (
        await this.clientsRepository.hasOutstandingTrays(
          id,
          current.delivery_group_id,
          tx,
        )
      ) {
        throw new ConflictException(
          'This client still has trays outstanding on the current group. Record the returns first, then move the client.',
        );
      }
      if (await this.clientsRepository.hasOpenPaperActivity(id, tx)) {
        throw new ConflictException(
          'This client has orders or collections in a paper that is not FINALIZED. Finalize those papers first, then move the client.',
        );
      }
      const updated = await this.clientsRepository.update(id, dto, tx);
      // D2: group and owner changes are audited; unchanged fields are omitted.
      const ownerChanged =
        dto.owner_distributor_id !== undefined &&
        dto.owner_distributor_id !== current.owner_distributor_id;
      await recordChange(tx, {
        entity: 'master_client',
        entityId: id,
        action: 'CLIENT_GROUP_CHANGED',
        userId: actorId,
        details: {
          deliveryGroupId: {
            from: current.delivery_group_id,
            to: dto.delivery_group_id,
          },
          ...(ownerChanged && {
            ownerDistributorId: {
              from: current.owner_distributor_id,
              to: dto.owner_distributor_id,
            },
          }),
        },
      });
      return updated;
    });
  }

  async delete(id: number) {
    await this.findById(id);

    return this.clientsRepository.delete(id);
  }
}
