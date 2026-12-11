import {
  Controller,
  Get,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service.js';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Controller('health')
export class HealthController implements OnModuleDestroy {
  // One client for every readiness check. A new connection per request would
  // let anonymous callers churn Redis connections (SA-1).
  private redisClient: Redis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  check() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async ready() {
    const [dbOk, redisOk] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);

    if (!dbOk) {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        database: 'down',
        redis: redisOk ? 'up' : 'down',
      });
    }

    return {
      status: 'ready',
      database: 'up',
      redis: redisOk ? 'up' : 'degraded',
    };
  }

  private async checkDatabase(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  private getRedisClient(): Redis {
    if (!this.redisClient || this.redisClient.status === 'end') {
      const client = new Redis({
        host: this.config.get<string>('REDIS_HOST', 'localhost'),
        port: this.config.get<number>('REDIS_PORT', 6379),
        password: this.config.get<string>('REDIS_PASSWORD') || undefined,
        tls: this.config.get<boolean>('REDIS_TLS') ? {} : undefined,
        lazyConnect: true,
        connectTimeout: 1000,
        maxRetriesPerRequest: 0,
      });

      // Without a listener, ioredis emits an unhandled 'error' event and the
      // process exits when Redis is down.
      client.on('error', () => undefined);

      this.redisClient = client;
    }

    return this.redisClient;
  }

  private async checkRedis(): Promise<boolean> {
    const client = this.getRedisClient();
    try {
      if (client.status === 'wait') {
        await client.connect();
      }
      await client.ping();
      return true;
    } catch {
      return false;
    }
  }

  onModuleDestroy(): void {
    this.redisClient?.disconnect();
    this.redisClient = null;
  }
}
