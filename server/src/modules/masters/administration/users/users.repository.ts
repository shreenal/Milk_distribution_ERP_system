import { ConflictException, Injectable } from '@nestjs/common';

import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

const userSelect = {
  id: true,
  role_id: true,
  username: true,
  email: true,
  first_name: true,
  last_name: true,
  created_at: true,
  updated_at: true,
  is_active: true,
  role: {
    select: {
      name: true,
    },
  },
} satisfies Prisma.usersSelect;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.users.findMany({
      select: userSelect,
      orderBy: {
        id: 'asc',
      },
    });
  }

  findById(id: number) {
    return this.prisma.users.findUnique({ where: { id }, select: userSelect });
  }

  findByIdWithPassword(id: number) {
    return this.prisma.users.findUnique({
      where: { id },
      include: {
        role: true,
      },
    });
  }

  findByUsername(username: string) {
    return this.prisma.users.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        password: true,
        is_active: true,
        role: {
          select: {
            name: true,
          },
        },
      },
    });
  }

  findByEmail(email: string) {
    return this.prisma.users.findUnique({
      where: { email },
    });
  }

  create(dto: CreateUserDto) {
    return this.prisma.users.create({
      data: dto,
      select: userSelect,
    });
  }

  private async updateInDb(
    db: Prisma.TransactionClient | PrismaService,
    id: number,
    dto: UpdateUserDto,
    revokeSessions: boolean,
  ) {
    const user = await db.users.update({
      where: { id },
      data: dto,
      select: userSelect,
    });
    if (revokeSessions) {
      await db.refresh_token.updateMany({
        where: { user_id: id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
    }
    return user;
  }

  update(
    id: number,
    dto: UpdateUserDto,
    options: { revokeSessions?: boolean } = {},
    db?: Prisma.TransactionClient,
  ) {
    if (db) {
      return this.updateInDb(db, id, dto, !!options.revokeSessions);
    }
    if (!options.revokeSessions) {
      return this.prisma.users.update({
        where: { id },
        data: dto,
        select: userSelect,
      });
    }

    return this.prisma.$transaction((tx) => this.updateInDb(tx, id, dto, true));
  }

  delete(
    id: number,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    return db.users.delete({
      where: { id },
      select: userSelect,
    });
  }

  // C5: lock the active admin rows before counting, so two concurrent
  // demotions or deactivations cannot both pass the last-admin check.
  async withActiveAdminLock<T>(
    excludeUserId: number,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM users
        WHERE is_active = true
          AND role_id IN (SELECT id FROM roles WHERE name = 'ADMIN')
        ORDER BY id
        FOR UPDATE`;
      const others = await tx.users.count({
        where: {
          id: { not: excludeUserId },
          is_active: true,
          role: { name: 'ADMIN' },
        },
      });
      if (others === 0) {
        throw new ConflictException(
          'This is the last active administrator. Create or activate another administrator first.',
        );
      }
      return work(tx);
    });
  }

  // M-5: active administrators other than `excludeUserId`.
  countActiveAdmins(excludeUserId: number) {
    return this.prisma.users.count({
      where: {
        id: { not: excludeUserId },
        is_active: true,
        role: { name: 'ADMIN' },
      },
    });
  }

  // HI-5: a user who signed, audited or voided anything must stay (deactivate instead).
  async hasHistory(id: number) {
    const counts = await Promise.all([
      this.prisma.paper_audit_log.count({ where: { user_id: id } }),
      this.prisma.purchase_paper.count({ where: { signed_off_by: id } }),
      this.prisma.paper_void_log.count({ where: { user_id: id } }),
      this.prisma.change_audit_log.count({ where: { user_id: id } }),
    ]);
    return counts.some((n) => n > 0);
  }
}
