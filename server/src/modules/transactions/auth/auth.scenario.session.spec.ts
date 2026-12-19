/**
 * Auth session scenarios: login, refresh rotation and reuse detection, logout,
 * logout-all, /me, and the cookie service's option branches.
 *
 * There is no approved scenario ID for these paths; they are written against
 * the implementation (auth.controller.ts, auth.service.ts, auth-cookie.service.ts,
 * refresh-token.repository.ts, jwt.strategy.ts).
 */
import { StrictParamValidationPipe } from '../../../common/pipes/strict-param-validation.pipe.js';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { testPrisma as db } from '../../../../test/helper/db.js';
import { PrismaModule } from '../../../prisma/prisma.module.js';
import { AllExceptionsFilter } from '../../../common/filters/all-exceptions.filter.js';
import { AuthModule } from './auth.module.js';
import {
  AuthCookieService,
  REFRESH_COOKIE_NAME,
} from './auth-cookie.service.js';

process.env.SECRET ??= 'auth-test-secret-0123456789abcdef';
process.env.CORS_ORIGINS ??= 'http://localhost:5173';

const HASH = bcrypt.hashSync('secret', 4);

let app: NestExpressApplication;
let server: Parameters<typeof request>[0];
const created: number[] = [];

const cookieOf = (res: request.Response): string | undefined => {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const line = raw?.find((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`));
  return line?.split(';')[0].slice(REFRESH_COOKIE_NAME.length + 1);
};

const cookieOptionsOf = (res: request.Response): string => {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return raw?.find((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`)) ?? '';
};

async function newUser(role: 'ADMIN' | 'EMPLOYEE' = 'EMPLOYEE', active = true) {
  const r = await db.roles.upsert({
    where: { name: role },
    update: {},
    create: { name: role },
  });
  const sfx = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const u = await db.users.create({
    data: {
      role_id: r.id,
      username: `auth-${sfx}`,
      email: `auth-${sfx}@auth.test`,
      password: HASH,
      first_name: 'A',
      last_name: 'U',
      is_active: active,
    },
  });
  created.push(u.id);
  return u;
}

const login = (username: string, password = 'secret') =>
  request(server).post('/api/auth/login').send({ username, password });

const refresh = (cookie?: string, origin?: string) => {
  let r = request(server).post('/api/auth/refresh');
  if (cookie) r = r.set('Cookie', `${REFRESH_COOKIE_NAME}=${cookie}`);
  if (origin) r = r.set('Origin', origin);
  return r;
};

const bearer = (token: string) => `Bearer ${token}`;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true }),
      PrismaModule,
      AuthModule,
    ],
  }).compile();

  app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  app.useBodyParser('json', { limit: '1mb' });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new StrictParamValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  await app.listen(0);
  server = app.getHttpServer();
}, 120_000);

afterAll(async () => {
  if (created.length) {
    await db.refresh_token.deleteMany({ where: { user_id: { in: created } } });
    await db.users.deleteMany({ where: { id: { in: created } } });
  }
  await app?.close();
});

describe('POST /auth/login', () => {
  it('valid credentials → 200 with an access token, the user and an httpOnly refresh cookie', async () => {
    const u = await newUser('EMPLOYEE');
    const res = await login(u.username);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.user).toEqual({
      id: u.id,
      username: u.username,
      role: 'EMPLOYEE',
    });
    expect(typeof res.body.accessToken).toBe('string');
    expect(res.body.refreshToken).toBeUndefined();

    const options = cookieOptionsOf(res);
    expect(options).toContain('HttpOnly');
    expect(options).toContain('Path=/api/auth');
    expect(options).toContain('SameSite=Lax');

    const refreshToken = cookieOf(res)!;
    const stored = await db.refresh_token.findFirst({
      where: { user_id: u.id },
    });
    expect(stored).not.toBeNull();
    // only the sha256 hash is stored
    expect(stored!.token_hash).not.toBe(refreshToken);
    expect(stored!.revoked_at).toBeNull();

    const me = await request(server)
      .get('/api/auth/me')
      .set('Authorization', bearer(res.body.accessToken));
    expect(me.status, JSON.stringify(me.body)).toBe(200);
    expect(me.body).toEqual({
      id: u.id,
      username: u.username,
      role: 'EMPLOYEE',
    });
  });

  it('an untrusted Origin → 403 and no cookie; a configured Origin → 200', async () => {
    const u = await newUser();

    const bad = await request(server)
      .post('/api/auth/login')
      .set('Origin', 'http://evil.test')
      .send({ username: u.username, password: 'secret' });
    expect(bad.status).toBe(403);
    expect(bad.body.message).toBe('Untrusted origin');
    expect(bad.headers['set-cookie']).toBeUndefined();
    expect(await db.refresh_token.count({ where: { user_id: u.id } })).toBe(0);

    const good = await request(server)
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ username: u.username, password: 'secret' });
    expect(good.status, JSON.stringify(good.body)).toBe(200);
    expect(cookieOf(good)).toBeDefined();
  });

  it('wrong password and unknown user → the same 401', async () => {
    const u = await newUser();
    const wrong = await login(u.username, 'nope');
    expect(wrong.status).toBe(401);
    expect(wrong.body.message).toBe('Invalid credentials');

    const unknown = await login(`missing-${u.username}`, 'secret');
    expect(unknown.status).toBe(401);
    expect(unknown.body.message).toBe('Invalid credentials');
  });

  it('a deactivated account → 403 and no token', async () => {
    const u = await newUser('EMPLOYEE', false);
    const res = await login(u.username);
    expect(res.status).toBe(403);
    expect(res.body.message).toBe('This account has been deactivated');
    expect(await db.refresh_token.count({ where: { user_id: u.id } })).toBe(0);
  });

  it('a missing password → 400', async () => {
    const u = await newUser();
    const res = await request(server)
      .post('/api/auth/login')
      .send({ username: u.username });
    expect(res.status).toBe(400);
  });
});

describe('POST /auth/refresh', () => {
  it('rotates the token: a new cookie, the old row revoked and replaced_by set', async () => {
    const u = await newUser();
    const first = await login(u.username);
    const oldToken = cookieOf(first)!;

    const res = await refresh(oldToken);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.user).toEqual({
      id: u.id,
      username: u.username,
      role: 'EMPLOYEE',
    });
    const newToken = cookieOf(res)!;
    expect(newToken).not.toBe(oldToken);

    const rows = await db.refresh_token.findMany({
      where: { user_id: u.id },
      orderBy: { id: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].revoked_at).not.toBeNull();
    expect(rows[0].replaced_by).toBe(rows[1].id);
    expect(rows[1].revoked_at).toBeNull();

    const me = await request(server)
      .get('/api/auth/me')
      .set('Authorization', bearer(res.body.accessToken));
    expect(me.status).toBe(200);
  });

  it('no cookie → 401; an unknown token → 401', async () => {
    const none = await refresh();
    expect(none.status).toBe(401);
    expect(none.body.message).toBe('Invalid or expired refresh token');

    const bogus = await refresh('deadbeef');
    expect(bogus.status).toBe(401);
    expect(bogus.body.message).toBe('Invalid or expired refresh token');
  });

  it('an expired token → 401', async () => {
    const u = await newUser();
    const first = await login(u.username);
    const token = cookieOf(first)!;
    await db.refresh_token.updateMany({
      where: { user_id: u.id },
      data: { expires_at: new Date(Date.now() - 1000) },
    });
    const res = await refresh(token);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired refresh token');
  });

  it('an untrusted Origin → 403; a trusted one → 200', async () => {
    const u = await newUser();
    const token = cookieOf(await login(u.username))!;

    const bad = await refresh(token, 'http://evil.test');
    expect(bad.status).toBe(403);
    expect(bad.body.message).toBe('Untrusted origin');

    const good = await refresh(token, 'http://localhost:5173');
    expect(good.status, JSON.stringify(good.body)).toBe(200);
  });

  it('a reuse inside the 15 s grace keeps the winner valid', async () => {
    const u = await newUser();
    const oldToken = cookieOf(await login(u.username))!;
    const winner = await refresh(oldToken);
    expect(winner.status).toBe(200);

    const replay = await refresh(oldToken);
    expect(replay.status).toBe(401);

    const rows = await db.refresh_token.findMany({
      where: { user_id: u.id },
      orderBy: { id: 'asc' },
    });
    // the freshly issued token was not revoked by the replay
    expect(rows[1].revoked_at).toBeNull();
    const stillValid = await refresh(cookieOf(winner)!);
    expect(stillValid.status).toBe(200);
  });

  it('a reuse after the grace revokes every token of the user', async () => {
    const u = await newUser();
    const oldToken = cookieOf(await login(u.username))!;
    const winner = await refresh(oldToken);
    const fresh = cookieOf(winner)!;

    await db.refresh_token.updateMany({
      where: { user_id: u.id, replaced_by: { not: null } },
      data: { revoked_at: new Date(Date.now() - 60_000) },
    });

    const replay = await refresh(oldToken);
    expect(replay.status).toBe(401);

    const rows = await db.refresh_token.findMany({ where: { user_id: u.id } });
    expect(rows.every((r) => r.revoked_at !== null)).toBe(true);
    const afterReuse = await refresh(fresh);
    expect(afterReuse.status).toBe(401);
  });

  it('a token whose user was deactivated → 401 and the token stays consumed', async () => {
    const u = await newUser();
    const token = cookieOf(await login(u.username))!;
    await db.users.update({ where: { id: u.id }, data: { is_active: false } });
    const res = await refresh(token);
    expect(res.status).toBe(401);
    const rows = await db.refresh_token.findMany({ where: { user_id: u.id } });
    expect(rows.every((r) => r.revoked_at !== null)).toBe(true);
  });
});

describe('logout and logout-all', () => {
  it('logout revokes the cookie token and clears the cookie', async () => {
    const u = await newUser();
    const token = cookieOf(await login(u.username))!;
    const res = await request(server)
      .post('/api/auth/logout')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${token}`);
    expect(res.status).toBe(204);
    expect(cookieOptionsOf(res)).toContain('Expires=Thu, 01 Jan 1970');
    const rows = await db.refresh_token.findMany({ where: { user_id: u.id } });
    expect(rows.every((r) => r.revoked_at !== null)).toBe(true);

    const after = await refresh(token);
    expect(after.status).toBe(401);
  });

  it('logout without a cookie → 204; an untrusted Origin → 403', async () => {
    expect((await request(server).post('/api/auth/logout')).status).toBe(204);
    const bad = await request(server)
      .post('/api/auth/logout')
      .set('Origin', 'http://evil.test');
    expect(bad.status).toBe(403);
  });

  it('logout-all revokes every session of the caller', async () => {
    const u = await newUser();
    const first = cookieOf(await login(u.username))!;
    const second = await login(u.username);
    const res = await request(server)
      .post('/api/auth/logout-all')
      .set('Authorization', bearer(second.body.accessToken));
    expect(res.status).toBe(204);
    expect(cookieOptionsOf(res)).toContain('Expires=Thu, 01 Jan 1970');

    const rows = await db.refresh_token.findMany({ where: { user_id: u.id } });
    expect(rows.length).toBe(2);
    expect(rows.every((r) => r.revoked_at !== null)).toBe(true);
    expect((await refresh(first)).status).toBe(401);

    const anon = await request(server).post('/api/auth/logout-all');
    expect(anon.status).toBe(401);
  });
});

describe('GET /auth/me', () => {
  it('no token → 401; a garbage token → 401', async () => {
    expect((await request(server).get('/api/auth/me')).status).toBe(401);
    expect(
      (
        await request(server)
          .get('/api/auth/me')
          .set('Authorization', bearer('not-a-jwt'))
      ).status,
    ).toBe(401);
  });

  it('a valid token for a deactivated user → 401 (the guard re-reads the user)', async () => {
    const u = await newUser();
    const res = await login(u.username);
    await db.users.update({ where: { id: u.id }, data: { is_active: false } });
    const me = await request(server)
      .get('/api/auth/me')
      .set('Authorization', bearer(res.body.accessToken));
    expect(me.status).toBe(401);
  });
});

describe('AuthCookieService', () => {
  const res = () => {
    const calls: { name: string; value: string; options: unknown }[] = [];
    const cleared: { name: string; options: unknown }[] = [];
    return {
      calls,
      cleared,
      cookie(name: string, value: string, options: unknown) {
        calls.push({ name, value, options });
      },
      clearCookie(name: string, options: unknown) {
        cleared.push({ name, options });
      },
    };
  };

  it('set/clear use the refresh TTL, the scoped path and the configured SameSite', () => {
    const svc = new AuthCookieService(
      new ConfigService({
        CORS_ORIGINS: 'http://a.test, http://b.test',
        REFRESH_TOKEN_TTL_DAYS: 3,
        REFRESH_COOKIE_SAMESITE: 'strict',
        REFRESH_COOKIE_SECURE: 'false',
      }),
    );
    const r = res();
    svc.set(r as never, 'tok');
    expect(r.calls[0]).toEqual({
      name: REFRESH_COOKIE_NAME,
      value: 'tok',
      options: {
        httpOnly: true,
        secure: false,
        sameSite: 'strict',
        path: '/api/auth',
        maxAge: 3 * 24 * 60 * 60 * 1000,
      },
    });
    svc.clear(r as never);
    expect(r.cleared[0]).toEqual({
      name: REFRESH_COOKIE_NAME,
      options: {
        httpOnly: true,
        secure: false,
        sameSite: 'strict',
        path: '/api/auth',
      },
    });
  });

  it('SameSite=None forces Secure; REFRESH_COOKIE_SECURE=true wins otherwise', () => {
    const none = new AuthCookieService(
      new ConfigService({
        REFRESH_COOKIE_SAMESITE: 'none',
        REFRESH_COOKIE_SECURE: 'false',
      }),
    );
    const r1 = res();
    none.set(r1 as never, 't');
    expect((r1.calls[0].options as { secure: boolean }).secure).toBe(true);

    const forced = new AuthCookieService(
      new ConfigService({ REFRESH_COOKIE_SECURE: 'TRUE' }),
    );
    const r2 = res();
    forced.set(r2 as never, 't');
    expect((r2.calls[0].options as { secure: boolean }).secure).toBe(true);
  });

  it('defaults to Secure in every environment (C1)', () => {
    const prev = process.env.NODE_ENV;
    const svc = new AuthCookieService(new ConfigService({}));
    const r = res();
    try {
      process.env.NODE_ENV = 'production';
      svc.set(r as never, 't');
      expect((r.calls[0].options as { secure: boolean }).secure).toBe(true);
      process.env.NODE_ENV = 'test';
      svc.set(r as never, 't');
      expect((r.calls[1].options as { secure: boolean }).secure).toBe(true);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it('read handles a missing header, other cookies, empty values and "=" in the value', () => {
    const svc = new AuthCookieService(new ConfigService({}));
    const read = (cookie?: string) =>
      svc.read({ headers: cookie === undefined ? {} : { cookie } } as never);

    expect(read()).toBeUndefined();
    expect(read('a=1; b=2')).toBeUndefined();
    expect(read(`${REFRESH_COOKIE_NAME}=`)).toBeUndefined();
    expect(read(`noequals; ${REFRESH_COOKIE_NAME}=abc`)).toBe('abc');
    expect(read(`x=1; ${REFRESH_COOKIE_NAME}=a=b; y=2`)).toBe('a=b');
  });

  it('assertTrustedOrigin allows a missing Origin and configured origins only', () => {
    const svc = new AuthCookieService(
      new ConfigService({ CORS_ORIGINS: 'http://a.test' }),
    );
    expect(() =>
      svc.assertTrustedOrigin({ headers: {} } as never),
    ).not.toThrow();
    expect(() =>
      svc.assertTrustedOrigin({
        headers: { origin: 'http://a.test' },
      } as never),
    ).not.toThrow();
    expect(() =>
      svc.assertTrustedOrigin({
        headers: { origin: 'http://b.test' },
      } as never),
    ).toThrow('Untrusted origin');
  });
});
