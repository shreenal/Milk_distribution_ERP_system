import { Prisma } from '../../generated/prisma/client.js';

/** One UTC NOW() expression for all raw SQL writes. */
export const SQL_NOW_UTC = Prisma.sql`(now() AT TIME ZONE 'UTC')`;
