import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { RolesRepository } from '../roles/roles.repository.js';

import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersRepository } from './users.repository.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly rolesRepository: RolesRepository,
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
    const role = await this.rolesRepository.findById(dto.role_id);

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    const existingUsername = await this.usersRepository.findByUsername(
      dto.username,
    );

    if (existingUsername) {
      throw new ConflictException('Username already exists');
    }

    const existingEmail = await this.usersRepository.findByEmail(dto.email);

    if (existingEmail) {
      throw new ConflictException('Email already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    return this.usersRepository.create({
      ...dto,
      password: hashedPassword,
    });
  }

  async update(id: number, dto: UpdateUserDto) {
    const user = await this.findById(id);
    let newRoleName = user.role.name;

    if (dto.role_id !== undefined) {
      const role = await this.rolesRepository.findById(dto.role_id);

      if (!role) {
        throw new NotFoundException('Role not found');
      }
      newRoleName = role.name;
    }

    // M-5: the last active administrator can neither be deactivated nor demoted.
    const staysActiveAdmin =
      (dto.is_active ?? user.is_active) && newRoleName === 'ADMIN';
    if (user.is_active && user.role.name === 'ADMIN' && !staysActiveAdmin) {
      await this.assertAnotherActiveAdmin(id);
    }

    if (dto.username) {
      const existingUsername = await this.usersRepository.findByUsername(
        dto.username,
      );

      if (existingUsername && existingUsername.id !== id) {
        throw new ConflictException('Username already exists');
      }
    }

    if (dto.email) {
      const existingEmail = await this.usersRepository.findByEmail(dto.email);

      if (existingEmail && existingEmail.id !== id) {
        throw new ConflictException('Email already exists');
      }
    }

    const updateData: UpdateUserDto = { ...dto };

    if (dto.password) {
      updateData.password = await bcrypt.hash(dto.password, 10);
    }

    const revokeSessions = !!dto.password || dto.is_active === false;

    return this.usersRepository.update(id, updateData, { revokeSessions });
  }

  async delete(id: number) {
    const user = await this.findById(id);

    if (user.is_active && user.role.name === 'ADMIN') {
      await this.assertAnotherActiveAdmin(id);
    }

    if (await this.usersRepository.hasHistory(id)) {
      throw new ConflictException(
        'This user appears in the paper audit log, a purchase sign-off or a void record, so it cannot be deleted. Deactivate the user instead.',
      );
    }

    return this.usersRepository.delete(id);
  }

  private async assertAnotherActiveAdmin(id: number) {
    if ((await this.usersRepository.countActiveAdmins(id)) === 0) {
      throw new ConflictException(
        'This is the last active administrator. Create or activate another administrator first.',
      );
    }
  }
}
