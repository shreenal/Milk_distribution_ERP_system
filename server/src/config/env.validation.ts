import Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().default(3000),

  DATABASE_URL: Joi.string().uri().required(),

  DB_POOL_MAX: Joi.number().default(10),
  DB_CONNECTION_TIMEOUT_MS: Joi.number().default(5000),
  DB_IDLE_TIMEOUT_MS: Joi.number().default(30000),
  DB_STATEMENT_TIMEOUT_MS: Joi.number().default(15000),

  // SECURITY_AUDIT §5: the JWT signing secret needs at least 32 characters.
  SECRET: Joi.string().min(32).required(),
  ACCESS_TOKEN_TTL: Joi.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: Joi.number().default(7),
  // B1: exact number of reverse proxies in front of the API (0 = direct).
  TRUST_PROXY_HOPS: Joi.number().min(0).default(0),
  CORS_ORIGINS: Joi.string().required(),

  // C2: the web app and the API must run on the same site, so SameSite=lax.
  // A cross-site setup needs REFRESH_COOKIE_SAMESITE=none (forces Secure).
  REFRESH_COOKIE_SAMESITE: Joi.string()
    .valid('lax', 'strict', 'none')
    .default('lax'),
  // C1: Secure by default. Local development without HTTPS must opt out with
  // REFRESH_COOKIE_SECURE=false (or run on localhost, which browsers treat as secure).
  REFRESH_COOKIE_SECURE: Joi.boolean().default(true),
  ENABLE_SWAGGER: Joi.boolean().default(false),

  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),
  REDIS_TLS: Joi.boolean().default(false),
});
