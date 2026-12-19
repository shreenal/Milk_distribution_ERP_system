import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../types/transaction.types.js';
import {
  PropagationOutboxType,
  PROPAGATION_OUTBOX_MAX_ATTEMPTS,
  PROPAGATION_OUTBOX_STATUS,
} from './propagation-queue.constants.js';
import { Prisma } from '../../../generated/prisma/client.js';

const STUCK_MAX_ATTEMPTS_ERROR =
  'Propagation outbox row was stuck in PROCESSING and reached the maximum number of attempts';

type PropagationOutboxRow = {
  id: number;
  type: string;
  paper_id: number;
  resume_from_id: number | null;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: Date;
  updated_at: Date;
};

@Injectable()
export class PropagationOutboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  async enqueue(
    type: PropagationOutboxType,
    paperId: number,
    resumeFromId: number | null,
    tx: PrismaOrTransaction,
  ) {
    const pending = await tx.propagation_outbox.findFirst({
      where: {
        type,
        paper_id: paperId,
        resume_from_id: resumeFromId,
        status: PROPAGATION_OUTBOX_STATUS.PENDING,
      },
    });
    if (pending) return pending; // a PENDING cascade hasn't started; it will read the latest data
    return tx.propagation_outbox.create({
      data: {
        type,
        paper_id: paperId,
        resume_from_id: resumeFromId,
      },
    });
  }

  async claimPending(limit: number): Promise<PropagationOutboxRow[]> {
    return this.prisma.$queryRaw<PropagationOutboxRow[]>(Prisma.sql`
      UPDATE propagation_outbox
      SET status = ${PROPAGATION_OUTBOX_STATUS.PROCESSING}, updated_at = (now() AT TIME ZONE 'UTC')
      WHERE id IN (
        SELECT id FROM propagation_outbox
        WHERE status = ${PROPAGATION_OUTBOX_STATUS.PENDING}
        ORDER BY id
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING *;
    `);
  }

  /**
   * PA-10.7: a newer job for the same paper, type and resume point that
   * completed supersedes older FAILED rows of that key. They become DISMISSED
   * (kept for the record) so a failure that a later run already fixed stops
   * blocking the next finalize (PA-8.4).
   */
  async markDone(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const done = await tx.propagation_outbox.update({
        where: { id },
        data: { status: PROPAGATION_OUTBOX_STATUS.DONE },
      });

      await tx.propagation_outbox.updateMany({
        where: {
          paper_id: done.paper_id,
          type: done.type,
          resume_from_id: done.resume_from_id,
          status: PROPAGATION_OUTBOX_STATUS.FAILED,
          id: { lt: done.id },
        },
        data: { status: PROPAGATION_OUTBOX_STATUS.DISMISSED },
      });

      return done;
    });
  }

  async markFailed(id: number, error: string, attempts: number) {
    return this.prisma.propagation_outbox.update({
      where: { id },
      data: {
        status: PROPAGATION_OUTBOX_STATUS.FAILED,
        last_error: error.slice(0, 2000),
        attempts,
      },
    });
  }

  async resetToPending(id: number, error: string, attempts: number) {
    return this.prisma.propagation_outbox.update({
      where: { id },
      data: {
        status: PROPAGATION_OUTBOX_STATUS.PENDING,
        last_error: error.slice(0, 2000),
        attempts,
      },
    });
  }

  async touchProcessing(id: number): Promise<void> {
    await this.prisma.propagation_outbox.updateMany({
      where: { id, status: PROPAGATION_OUTBOX_STATUS.PROCESSING },
      data: { updated_at: new Date() },
    });
  }

  async summarizeForPaper(paperId: number) {
    const [counts, failures] = await Promise.all([
      this.prisma.propagation_outbox.groupBy({
        by: ['status'],
        where: { paper_id: paperId },
        _count: { _all: true },
      }),
      this.prisma.propagation_outbox.findMany({
        where: {
          paper_id: paperId,
          status: PROPAGATION_OUTBOX_STATUS.FAILED,
        },
        select: {
          id: true,
          type: true,
          attempts: true,
          last_error: true,
          updated_at: true,
        },
        orderBy: { id: 'asc' },
      }),
    ]);

    const count = (status: string) =>
      counts.find((c) => c.status === status)?._count._all ?? 0;

    const pending = count(PROPAGATION_OUTBOX_STATUS.PENDING);
    const processing = count(PROPAGATION_OUTBOX_STATUS.PROCESSING);
    const failed = count(PROPAGATION_OUTBOX_STATUS.FAILED);
    const done = count(PROPAGATION_OUTBOX_STATUS.DONE);
    const dismissed = count(PROPAGATION_OUTBOX_STATUS.DISMISSED);

    const status: 'COMPLETE' | 'IN_PROGRESS' | 'FAILED' =
      failed > 0
        ? 'FAILED'
        : pending + processing > 0
          ? 'IN_PROGRESS'
          : 'COMPLETE';

    return { status, pending, processing, failed, done, dismissed, failures };
  }

  // PA-5.8: the same summary as summarizeForPaper, without failures[], for a
  // whole page of papers in one query. Every requested id is present.
  async summarizeForPapers(paperIds: number[]) {
    const result: Record<
      number,
      {
        status: 'COMPLETE' | 'IN_PROGRESS' | 'FAILED';
        pending: number;
        processing: number;
        failed: number;
        done: number;
        dismissed: number;
      }
    > = {};
    for (const id of paperIds) {
      result[id] = {
        status: 'COMPLETE',
        pending: 0,
        processing: 0,
        failed: 0,
        done: 0,
        dismissed: 0,
      };
    }

    const rows = await this.prisma.propagation_outbox.groupBy({
      by: ['paper_id', 'status'],
      where: { paper_id: { in: paperIds } },
      _count: { _all: true },
    });

    for (const row of rows) {
      const entry = result[row.paper_id];
      const n = row._count._all;
      if (row.status === PROPAGATION_OUTBOX_STATUS.PENDING) entry.pending = n;
      else if (row.status === PROPAGATION_OUTBOX_STATUS.PROCESSING)
        entry.processing = n;
      else if (row.status === PROPAGATION_OUTBOX_STATUS.FAILED)
        entry.failed = n;
      else if (row.status === PROPAGATION_OUTBOX_STATUS.DONE) entry.done = n;
      else if (row.status === PROPAGATION_OUTBOX_STATUS.DISMISSED)
        entry.dismissed = n;
    }

    for (const entry of Object.values(result)) {
      entry.status =
        entry.failed > 0
          ? 'FAILED'
          : entry.pending + entry.processing > 0
            ? 'IN_PROGRESS'
            : 'COMPLETE';
    }

    return result;
  }

  // PA-10.3: the one definition of a "problem" row. The list and the per-row
  // actions (PA-10.11) share it so they cannot drift apart.
  private problemFilter(
    stuckAfterMs: number,
  ): Prisma.propagation_outboxWhereInput {
    const cutoff = new Date(Date.now() - stuckAfterMs);
    return {
      OR: [
        { status: PROPAGATION_OUTBOX_STATUS.FAILED },
        {
          status: {
            in: [
              PROPAGATION_OUTBOX_STATUS.PENDING,
              PROPAGATION_OUTBOX_STATUS.PROCESSING,
            ],
          },
          updated_at: { lt: cutoff },
        },
      ],
    };
  }
  /** FAILED rows plus rows stuck PENDING/PROCESSING, across all papers. Paged (PA-10.12). */
  async listProblems(
    stuckAfterMs: number,
    page: { limit: number; afterId?: number },
  ) {
    return this.prisma.propagation_outbox.findMany({
      where: {
        AND: [
          this.problemFilter(stuckAfterMs),
          page.afterId ? { id: { gt: page.afterId } } : {},
        ],
      },
      orderBy: { id: 'asc' },
      take: page.limit,
    });
  }

  async findRow(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.propagation_outbox.findUnique({ where: { id } });
  }

  // PA-10.11: 1 if the row was a problem row and was requeued, else 0.
  async requeueProblemRow(
    id: number,
    stuckAfterMs: number,
    db: PrismaOrTransaction = this.prisma,
  ): Promise<number> {
    const result = await db.propagation_outbox.updateMany({
      where: { id, ...this.problemFilter(stuckAfterMs) },
      data: {
        status: PROPAGATION_OUTBOX_STATUS.PENDING,
        attempts: 0,
        last_error: null,
      },
    });
    return result.count;
  }

  async dismissProblemRow(
    id: number,
    stuckAfterMs: number,
    db: PrismaOrTransaction = this.prisma,
  ): Promise<number> {
    const result = await db.propagation_outbox.updateMany({
      where: { id, ...this.problemFilter(stuckAfterMs) },
      data: { status: PROPAGATION_OUTBOX_STATUS.DISMISSED },
    });
    return result.count;
  }

  // PA-10.4: the row starts over, so the error of the failed run is cleared.
  async requeueFailedForPaper(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ): Promise<number> {
    const result = await db.propagation_outbox.updateMany({
      where: { paper_id: paperId, status: PROPAGATION_OUTBOX_STATUS.FAILED },
      data: {
        status: PROPAGATION_OUTBOX_STATUS.PENDING,
        attempts: 0,
        last_error: null,
      },
    });

    return result.count;
  }

  /**
   * PA-10.6: an admin gives up on FAILED rows. They stay in the table with
   * status DISMISSED (evidence), so they stop blocking the next finalize.
   * Returns the rows that were dismissed.
   */
  async dismissFailedForPaper(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const rows = await db.propagation_outbox.findMany({
      where: { paper_id: paperId, status: PROPAGATION_OUTBOX_STATUS.FAILED },
      select: { id: true, type: true, last_error: true },
      orderBy: { id: 'asc' },
    });

    if (rows.length === 0) return rows;

    await db.propagation_outbox.updateMany({
      where: {
        id: { in: rows.map((r) => r.id) },
        status: PROPAGATION_OUTBOX_STATUS.FAILED,
      },
      data: { status: PROPAGATION_OUTBOX_STATUS.DISMISSED },
    });

    return rows;
  }

  /**
   * A row stuck in PROCESSING is requeued and counts as one attempt. At max
   * attempts (5) it becomes FAILED with the stuck reason (owner approval,
   * 2026-12-18; PARKED_RULES CT-10.6).
   */
  async requeueStuckProcessing(stuckSinceMs: number): Promise<number> {
    const cutoff = new Date(Date.now() - stuckSinceMs);
    const stuck = {
      status: PROPAGATION_OUTBOX_STATUS.PROCESSING,
      updated_at: { lt: cutoff },
    };

    return this.prisma.$transaction(async (tx) => {
      const requeued = await tx.propagation_outbox.updateMany({
        where: {
          ...stuck,
          attempts: { lt: PROPAGATION_OUTBOX_MAX_ATTEMPTS - 1 },
        },
        data: {
          status: PROPAGATION_OUTBOX_STATUS.PENDING,
          attempts: { increment: 1 },
        },
      });
      const failed = await tx.propagation_outbox.updateMany({
        where: {
          ...stuck,
          attempts: { gte: PROPAGATION_OUTBOX_MAX_ATTEMPTS - 1 },
        },
        data: {
          status: PROPAGATION_OUTBOX_STATUS.FAILED,
          attempts: { increment: 1 },
          last_error: STUCK_MAX_ATTEMPTS_ERROR.slice(0, 2000),
        },
      });
      return requeued.count + failed.count;
    });
  }
}
