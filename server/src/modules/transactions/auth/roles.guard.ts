import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

import { Reflector } from '@nestjs/core';

import { ROLES_KEY } from './roles.decorator.js';

type AuthenticatedUser = {
  role: 'ADMIN' | 'EMPLOYEE';
};

type AuthenticatedRequest = {
  user: AuthenticatedUser;
};

type Role = AuthenticatedUser['role'];

const roleHierarchy: Record<Role, number> = {
  ADMIN: 2,
  EMPLOYEE: 1,
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      return false;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const user = request.user;

    // A2 / F-01: any listed role passes. A higher role also passes through the
    // hierarchy, so @Roles('EMPLOYEE', 'ADMIN') allows both EMPLOYEE and ADMIN.
    return requiredRoles.some(
      (role) => roleHierarchy[user.role] >= roleHierarchy[role],
    );
  }
}
