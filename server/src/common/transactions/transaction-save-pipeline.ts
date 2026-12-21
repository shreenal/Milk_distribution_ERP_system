import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

import { runSerializableTransaction } from './transaction-runner.js';
import type { TransactionSaveResult } from './save-result.js';
import type { TransactionOptions } from './transaction-options.js';
import { recordChange, type ChangeAuditEntry } from '../audit/change-audit.js';

type Awaitable<T> = T | Promise<T>;

export type SaveChangePlan<TWrite = void> = {
  changed: boolean;
  write: () => Awaitable<TWrite>;
  /**
   * G-7: when present, the pipeline writes this audit row with `recordChange`
   * in the same transaction, only when `changed` is true. A callback is
   * evaluated after `write`, for audits that read values produced by it.
   */
  audit?: ChangeAuditEntry | null | (() => ChangeAuditEntry | null);
};

export type TransactionSavePipeline<TContext, TResult, TWrite = void> = {
  loadContext: (tx: Prisma.TransactionClient) => Awaitable<TContext>;
  plan: (
    context: TContext,
    tx: Prisma.TransactionClient,
  ) => Awaitable<SaveChangePlan<TWrite>>;
  currentToken: (context: TContext) => Date | null;
  /** Returns the new token, or null when the save advances no single token. */
  advanceToken: (
    context: TContext,
    tx: Prisma.TransactionClient,
  ) => Awaitable<Date | null>;
  buildResponse: (
    context: TContext,
    result: TransactionSaveResult,
    tx: Prisma.TransactionClient,
    writeResult: TWrite | undefined,
  ) => Awaitable<TResult>;
  /** Runs after the transaction commits (for logs only, never writes). */
  afterCommit?: (
    context: TContext,
    result: TransactionSaveResult,
    writeResult: TWrite | undefined,
  ) => Awaitable<void>;
  /** Optional transaction timeout override (for example 30 s admin saves). */
  timeoutMs?: number;
};

/**
 * One save pipeline: load context, plan the diff, advance the token only for a
 * real change, write inside the same serializable transaction, then build the
 * response. A no-op keeps the current token and writes nothing.
 */
export async function runTransactionSave<TContext, TResult, TWrite = void>(
  prisma: PrismaService,
  pipeline: TransactionSavePipeline<TContext, TResult, TWrite>,
  options: TransactionOptions = {},
): Promise<TResult> {
  let committedContext: TContext | undefined;
  let committedResult: TransactionSaveResult | undefined;
  let committedWrite: TWrite | undefined;

  const response = await runSerializableTransaction(
    prisma,
    async (tx) => {
      const context = await pipeline.loadContext(tx);
      const plan = await pipeline.plan(context, tx);

      let token = pipeline.currentToken(context);
      let writeResult: TWrite | undefined;

      if (plan.changed) {
        token = await pipeline.advanceToken(context, tx);
        writeResult = await plan.write();
        const audit =
          typeof plan.audit === 'function' ? plan.audit() : plan.audit;
        if (audit) {
          await recordChange(tx, audit);
        }
      }

      const result: TransactionSaveResult = {
        success: true,
        changed: plan.changed,
        token: token?.toISOString() ?? null,
      };

      committedContext = context;
      committedResult = result;
      committedWrite = writeResult;

      return pipeline.buildResponse(context, result, tx, writeResult);
    },
    options.timeoutMs !== undefined
      ? { ...options, timeoutMs: pipeline.timeoutMs ?? options.timeoutMs }
      : { ...options, timeoutMs: pipeline.timeoutMs },
  );

  if (pipeline.afterCommit && committedContext && committedResult) {
    await pipeline.afterCommit(
      committedContext,
      committedResult,
      committedWrite,
    );
  }

  return response;
}
