import { describe, expect, it } from 'vitest';
import { envValidationSchema } from './env.validation.js';

const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  CORS_ORIGINS: 'http://localhost:5173',
};

describe('env.validation SECRET', () => {
  it('rejects a SECRET shorter than 32 characters', () => {
    const { error } = envValidationSchema.validate({
      ...base,
      SECRET: 'a'.repeat(31),
    });
    expect(error?.message).toContain('SECRET');
  });

  it('accepts a SECRET of 32 characters', () => {
    const { error } = envValidationSchema.validate({
      ...base,
      SECRET: 'a'.repeat(32),
    });
    expect(error).toBeUndefined();
  });
});
