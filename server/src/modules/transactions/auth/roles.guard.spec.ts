import { describe, expect, it, vi } from 'vitest';
import { RolesGuard } from './roles.guard.js';

function guard(
  requiredRoles: ('ADMIN' | 'EMPLOYEE')[] | undefined,
  role: 'ADMIN' | 'EMPLOYEE',
) {
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(requiredRoles),
  };
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user: { role } }),
    }),
  };
  return new RolesGuard(reflector as never).canActivate(context as never);
}

describe('RolesGuard (A2 / F-01)', () => {
  it('ADMIN satisfies @Roles(EMPLOYEE, ADMIN) and @Roles(ADMIN)', () => {
    expect(guard(['EMPLOYEE', 'ADMIN'], 'ADMIN')).toBe(true);
    expect(guard(['ADMIN'], 'ADMIN')).toBe(true);
  });

  it('EMPLOYEE satisfies @Roles(EMPLOYEE, ADMIN) and @Roles(EMPLOYEE)', () => {
    expect(guard(['EMPLOYEE', 'ADMIN'], 'EMPLOYEE')).toBe(true);
    expect(guard(['EMPLOYEE'], 'EMPLOYEE')).toBe(true);
  });

  it('EMPLOYEE does not satisfy @Roles(ADMIN)', () => {
    expect(guard(['ADMIN'], 'EMPLOYEE')).toBe(false);
  });

  it('no @Roles metadata denies access', () => {
    expect(guard(undefined, 'ADMIN')).toBe(false);
  });
});
