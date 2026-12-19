import { Injectable, NotFoundException } from '@nestjs/common';

import { RolesRepository } from './roles.repository.js';

// C6: roles are fixed to ADMIN and EMPLOYEE (see roles.guard.ts).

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
}
