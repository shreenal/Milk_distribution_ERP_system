import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/client.js';
import { createPgAdapter } from '../lib/pg-adapter.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor() {
    super({ adapter: createPgAdapter() });
  }

  // F1 / OD-9.13: the NULLS NOT DISTINCT product identity index and the
  // case-insensitive brand+name index exist only in raw migrations. Fail
  // startup if either is missing instead of silently losing it.
  async onModuleInit(): Promise<void> {
    const rows = await this.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'master_product'
         AND indexname IN (
          'master_product_identity_nulls_equal_key',
          'master_product_brand_name_ci_key'
        )`;
    const present = new Set(rows.map((r) => r.indexname));
    if (!present.has('master_product_identity_nulls_equal_key')) {
      throw new Error(
        'Required database index master_product_identity_nulls_equal_key (NULLS NOT DISTINCT) is missing. Run the database migrations.',
      );
    }
    if (!present.has('master_product_brand_name_ci_key')) {
      throw new Error(
        'Required database index master_product_brand_name_ci_key is missing. Run the database migrations.',
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
