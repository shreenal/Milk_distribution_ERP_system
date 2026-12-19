import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  ThrottlerGuard,
  InjectThrottlerOptions,
  InjectThrottlerStorage,
} from '@nestjs/throttler';

import type {
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import { setCachedAuthPayload } from '../auth/request-auth.js';

@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwt: JwtService,
  ) {
    super(options, storage, reflector);
  }

  protected getTracker(req: Record<string, unknown>): Promise<string> {
    const headers = req.headers as { authorization?: string } | undefined;

    const authorization = headers?.authorization;

    if (authorization?.startsWith('Bearer ')) {
      const token = authorization.slice(7);
      try {
        const payload = this.jwt.verify<{
          sub?: number;
          username?: string;
          role?: string;
        }>(token);

        if (payload?.sub) {
          // G2: the auth guard reuses this result instead of verifying again.
          setCachedAuthPayload(req, token, payload);
          return Promise.resolve(`user:${payload.sub}`);
        }
      } catch {
        // Fall through to IP-based tracking.
      }
    }

    // B1: key on req.ip. The proxy trust is set to the exact number of proxies
    // (TRUST_PROXY_HOPS), so Express only takes the client address from
    // X-Forwarded-For when a trusted proxy added it.
    const ip = req.ip;
    return Promise.resolve(typeof ip === 'string' && ip ? ip : 'unknown');
  }
}
