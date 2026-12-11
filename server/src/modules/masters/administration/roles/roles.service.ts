import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreateRolesDto } from './dto/create-roles.dto.js';
import { UpdateRolesDto } from './dto/update-roles.dto.js';
import { RolesRepository } from './roles.repository.js';

// M-5: the role guard compares these exact names (roles.guard.ts).
export const PROTECTED_ROLE_NAMES = ['ADMIN', 'EMPLOYEE'];

@Injectable()
export class RolesService {
  constructor(private readonly rolesRepository: RolesRepository) {}

  findAll() {
    return this.rolesRepository.findAll();
  }

  async findById(id: number) {
    const role = await this.rolesRepository.findById(id);

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    return role;
  }

  async create(dto: CreateRolesDto) {
    const existingRole = await this.rolesRepository.findByName(dto.name);

    if (existingRole) {
      throw new ConflictException('Role already exists');
    }

    return this.rolesRepository.create(dto);
  }

  async update(id: number, dto: UpdateRolesDto) {
    const role = await this.findById(id);

    if (
      PROTECTED_ROLE_NAMES.includes(role.name) &&
      dto.name !== undefined &&
      dto.name !== role.name
    ) {
      throw new ConflictException(
        `The ${role.name} role is used by the access rules and cannot be renamed`,
      );
    }

    if (dto.name) {
      const existingRole = await this.rolesRepository.findByName(dto.name);

      if (existingRole && existingRole.id !== id) {
        throw new ConflictException('Role already exists');
      }
    }

    return this.rolesRepository.update(id, dto);
  }

  async delete(id: number) {
    const role = await this.findById(id);

    if (PROTECTED_ROLE_NAMES.includes(role.name)) {
      throw new ConflictException(
        `The ${role.name} role is used by the access rules and cannot be deleted`,
      );
    }

    return this.rolesRepository.delete(id);
  }
}
