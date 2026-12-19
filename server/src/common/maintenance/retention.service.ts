import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { PrismaService } from '../../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// F3: purge old technical rows. Audit tables are never purged.
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purge(): Promise<void> {
    const now = Date.now();
    const tokenCutoff = new Date(now - 30 * DAY_MS);
    const outboxCutoff = new Date(now - 90 * DAY_MS);

    const [tokens, outbox] = await Promise.all([
      this.prisma.refresh_token.deleteMany({
        where: {
          OR: [
            { expires_at: { lt: tokenCutoff } },
            { revoked_at: { lt: tokenCutoff } },
          ],
        },
      }),
      // Finished rows only. FAILED and DISMISSED stay as the record.
      this.prisma.propagation_outbox.deleteMany({
        where: { status: 'DONE', updated_at: { lt: outboxCutoff } },
      }),
    ]);

    if (tokens.count > 0 || outbox.count > 0) {
      this.logger.log(
        `Retention purge: ${tokens.count} refresh token(s), ${outbox.count} finished outbox row(s)`,
      );
    }
  }
}
