import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { RolesRepository } from '../roles/roles.repository.js';

import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersRepository } from './users.repository.js';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { recordChange } from '../../../../common/audit/change-audit.js';

// C6: roles are fixed to ADMIN and EMPLOYEE.
const FIXED_ROLE_NAMES = ['ADMIN', 'EMPLOYEE'];

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly rolesRepository: RolesRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.usersRepository.findAll();
  }

  async findById(id: number) {
    const user = await this.usersRepository.findById(id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async create(dto: CreateUserDto) {
    // C10: usernames and emails are stored lowercase.
    const username = dto.username.trim().toLowerCase();
    const email = dto.email.trim().toLowerCase();

    const role = await this.rolesRepository.findById(dto.role_id);

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    if (!FIXED_ROLE_NAMES.includes(role.name)) {
      throw new BadRequestException('Role must be ADMIN or EMPLOYEE');
    }

    const existingUsername =
      await this.usersRepository.findByUsername(username);

    if (existingUsername) {
      throw new ConflictException('Username already exists');
    }

    const existingEmail = await this.usersRepository.findByEmail(email);

    if (existingEmail) {
      throw new ConflictException('Email already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    return this.usersRepository.create({
      ...dto,
      username,
      email,
      password: hashedPassword,
    });
  }

  async update(id: number, dto: UpdateUserDto, currentUserId: number) {
    const user = await this.findById(id);
    let newRoleName = user.role.name;
    const username = dto.username?.trim().toLowerCase();
    const email = dto.email?.trim().toLowerCase();
    const normalizedDto: UpdateUserDto = {
      ...dto,
      ...(username !== undefined ? { username } : {}),
      ...(email !== undefined ? { email } : {}),
    };

    if (dto.role_id !== undefined) {
      const role = await this.rolesRepository.findById(dto.role_id);

      if (!role) {
        throw new NotFoundException('Role not found');
      }
      if (!FIXED_ROLE_NAMES.includes(role.name)) {
        throw new BadRequestException('Role must be ADMIN or EMPLOYEE');
      }

      newRoleName = role.name;
    }

    if (username) {
      const existingUsername =
        await this.usersRepository.findByUsername(username);

      if (existingUsername && existingUsername.id !== id) {
        throw new ConflictException('Username already exists');
      }
    }

    if (email) {
      const existingEmail = await this.usersRepository.findByEmail(email);

      if (existingEmail && existingEmail.id !== id) {
        throw new ConflictException('Email already exists');
      }
    }

    const updateData: UpdateUserDto = { ...normalizedDto };

    if (
      dto.password &&
      user.role.name === 'ADMIN' &&
      user.id !== currentUserId
    ) {
      throw new ForbiddenException(
        'Admins cannot change the password of another admin.',
      );
    }

    if (dto.password) {
      updateData.password = await bcrypt.hash(dto.password, 10);
    }

    const revokeSessions = !!dto.password || dto.is_active === false;

    // M-5 / C5: the last active administrator can neither be deactivated nor
    // demoted. The active admin rows are locked inside a transaction first.
    // D2: audit role, password and activation changes.
    const changes: Record<string, unknown> = {};
    if (dto.role_id !== undefined && newRoleName !== user.role.name) {
      changes.role = { from: user.role.name, to: newRoleName };
    }
    if (dto.password) changes.passwordReset = true;
    if (dto.is_active !== undefined && dto.is_active !== user.is_active) {
      changes.isActive = { from: user.is_active, to: dto.is_active };
    }

    const staysActiveAdmin =
      (dto.is_active ?? user.is_active) && newRoleName === 'ADMIN';

    // M-5 / C5 + D2: the update and its audit row commit together, and the
    // last-admin check locks the active admin rows first.
    const write = async (tx: Prisma.TransactionClient) => {
      const updated = await this.usersRepository.update(
        id,
        updateData,
        { revokeSessions },
        tx,
      );
      if (Object.keys(changes).length > 0) {
        await recordChange(tx, {
          entity: 'users',
          entityId: id,
          action: 'USER_SECURITY_CHANGED',
          userId: currentUserId,
          details: changes,
        });
      }
      return updated;
    };

    if (user.is_active && user.role.name === 'ADMIN' && !staysActiveAdmin) {
      return this.usersRepository.withActiveAdminLock(id, write);
    }
    return this.prisma.$transaction(write);
  }

  async delete(id: number) {
    const user = await this.findById(id);

    if (await this.usersRepository.hasHistory(id)) {
      throw new ConflictException(
        'This user appears in the audit log, a purchase sign-off or a void record, so it cannot be deleted. Deactivate the user instead.',
      );
    }

    if (user.is_active && user.role.name === 'ADMIN') {
      return this.usersRepository.withActiveAdminLock(id, (tx) =>
        this.usersRepository.delete(id, tx),
      );
    }

    return this.usersRepository.delete(id);
  }
}
