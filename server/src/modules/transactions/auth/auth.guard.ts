import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { UsersRepository } from '../../masters/administration/users/users.repository.js';
import {
  getCachedAuthPayload,
  setCachedAuthPayload,
} from '../../../common/auth/request-auth.js';

type AuthenticatedRequest = {
  headers?: { authorization?: string };
  user?: { id: number; username: string; role: string };
};

type JwtPayload = { sub?: number; username?: string; role?: string };

// G2: verifies the bearer token once per request (shared with the throttler)
// and loads the user from the database once.
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly usersRepository: UsersRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers?.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }

    const token = authorization.slice(7);
    let payload = getCachedAuthPayload<JwtPayload>(request, token);

    if (!payload) {
      try {
        payload = this.jwt.verify<JwtPayload>(token);
      } catch {
        throw new UnauthorizedException();
      }
      setCachedAuthPayload(request, token, payload);
    }

    if (!payload?.sub) {
      throw new UnauthorizedException();
    }

    const user = await this.usersRepository.findById(payload.sub);

    if (!user || !user.is_active) {
      throw new UnauthorizedException();
    }

    request.user = {
      id: user.id,
      username: user.username,
      role: user.role.name,
    };

    return true;
  }
}
