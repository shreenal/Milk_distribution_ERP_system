import { ConflictException, Injectable } from '@nestjs/common';

import { OrderPaperStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  addDaysUtc,
  formatIsoDate,
  istCalendarDate,
} from '../../modules/transactions/paper/paper-date.util.js';
import { sameDate } from '../transactions/change-planning/equality.js';
import { PrismaOrTransaction } from '../../types/transaction.types.js';

/** What a rate row means for pricing. `value` is any string that changes when an amount changes. */
export type RateState = {
  effective_from: Date;
  effective_to: Date | null;
  is_active: boolean;
  value: string;
};

type DayRange = { from: Date; to: Date | null };

// OD-10.8: papers whose prices are already final. DRAFT and NIGHT_SUBMITTED are
// still being priced, and REOPENED is the admin's explicit correction channel.
const COMPLETED = [
  OrderPaperStatus.MORNING_SUBMITTED,
  OrderPaperStatus.FINALIZED,
];

/**
 * A rate edit must never change what an already completed paper resolves to.
 * Frozen order lines survive an edit, but anything priced later (a reopened
 * correction, a morning-created line, an admin purchase-rate recalculation)
 * reads the rate tables again.
 */
@Injectable()
export class RateChangeGuardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * before = null for a create, after = null for a delete.
   * `lookbackDays`: a rate that is read a day BEFORE the sale date (distributor
   * rates of a PREVIOUS_DAY brand, PD-67) also affects the paper that many days
   * after its last effective day. Pass 1 for distributor rates, 0 for client rates.
   * `db`: pass the transaction that also writes the rate, so the check and the
   * write cannot be separated by a status change (OD-10.12).
   */
  async assertChangeAllowed(
    before: RateState | null,
    after: RateState | null,
    lookbackDays = 0,
    db: PrismaOrTransaction = this.prisma,
  ): Promise<void> {
    const ranges = this.affectedRanges(
      before?.is_active ? before : null,
      after?.is_active ? after : null,
    ).map((r) => ({
      from: r.from,
      to: r.to ? addDaysUtc(r.to, lookbackDays) : null,
    }));
    if (ranges.length === 0) return;

    const papers = await db.order_paper.findMany({
      where: {
        status: { in: COMPLETED },
        OR: ranges.map((r) => ({
          sale_date: { gte: r.from, ...(r.to ? { lte: r.to } : {}) },
        })),
      },
      select: { sale_date: true, status: true },
      orderBy: { sale_date: 'asc' },
      take: 5,
    });

    if (papers.length > 0) {
      const list = papers
        .map((p) => `${formatIsoDate(p.sale_date)} (${p.status})`)
        .join(', ');
      throw new ConflictException(
        `This rate change would alter pricing of completed papers: ${list}. Reopen or revert those papers first, or make the change effective from a later date.`,
      );
    }
  }

  // Sale dates (IST calendar days) on which the resolved rate could change.
  // Deliberately an over-approximation: it may refuse a harmless edit, never
  // allow a harmful one.
  private affectedRanges(
    before: RateState | null,
    after: RateState | null,
  ): DayRange[] {
    if (!before && !after) return [];
    if (!before || !after) return [this.range((before ?? after)!)];

    // Only the end date moved (e.g. closing an open-ended rate): just the days
    // between the old and the new end are affected.
    if (
      before.value === after.value &&
      sameDate(before.effective_from, after.effective_from)
    ) {
      const a = before.effective_to;
      const b = after.effective_to;
      if (sameDate(a, b)) return [];
      if (a === null || b === null) {
        return [{ from: addDaysUtc(istCalendarDate((a ?? b)!), 1), to: null }];
      }
      const [lo, hi] = a.getTime() < b.getTime() ? [a, b] : [b, a];
      return [
        { from: addDaysUtc(istCalendarDate(lo), 1), to: istCalendarDate(hi) },
      ];
    }

    return [this.range(before), this.range(after)];
  }

  private range(r: RateState): DayRange {
    return {
      from: istCalendarDate(r.effective_from),
      to: r.effective_to ? istCalendarDate(r.effective_to) : null,
    };
  }
}
