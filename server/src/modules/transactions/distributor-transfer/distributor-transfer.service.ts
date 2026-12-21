import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { DistributorTransferRepository } from './distributor-transfer.repository.js';
import { DistributorTransferBuilder } from './distributor-transfer.builder.js';
import { DistributorTransferValidationService } from './services/distributor-transfer-validation.service.js';
import { PrismaOrTransaction } from '../../../types/transaction.types.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { WorkflowStateService } from '../workflow/workflow-state.service.js';
import {
  DISTRIBUTOR_TRANSFER_ERRORS,
  STALE_DATA_MESSAGE,
} from './distributor-transfer.constants.js';
import { optimisticConcurrency } from '../../../common/transactions/optimistic-concurrency.service.js';
import { runSerializableTransaction } from '../../../common/transactions/transaction-runner.js';
import { runTransactionSave } from '../../../common/transactions/transaction-save-pipeline.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';
import { AUDIT_ACTIONS } from '../../../common/audit/audit-actions.constants.js';

export const EXPECTED_UPDATED_AT_REQUIRED_MESSAGE =
  'expectedUpdatedAt is required';

// DTF-1 / DTF-2: the internal finalize path has no token and no actor; the
// manual path always carries the token and the actor id.
export type GenerateTransferOptions =
  | { skipAuthorization: true; tx?: PrismaOrTransaction }
  | {
      skipAuthorization?: false;
      expectedUpdatedAt: string | null;
      actorId: number;
    };

export interface GenerateTransferResponse {
  success: boolean;
  changed: boolean;
  token: string;
  paper: { updated_at: Date; [key: string]: unknown };
  distributorTransferUpdatedAt: string;
  transfers?: unknown[];
  [key: string]: unknown;
}

@Injectable()
export class DistributorTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: DistributorTransferRepository,
    private readonly builder: DistributorTransferBuilder,
    private readonly validation: DistributorTransferValidationService,
    private readonly workflowState: WorkflowStateService,
  ) {}

  async getTransferSummary(paperId: number) {
    return runReadSnapshot(this.prisma, async (tx) => {
      const paper = await this.repository.findOrderPaperById(paperId, tx);
      if (!paper) {
        throw new NotFoundException(
          DISTRIBUTOR_TRANSFER_ERRORS.ORDER_PAPER_NOT_FOUND,
        );
      }

      const items = await this.repository.getTransferSourceItems(paperId, tx);
      const summaries = this.builder.buildTransferSummary(items);
      const transfers = this.builder.buildTransferGrids(summaries);

      return {
        paper,
        distributorTransferUpdatedAt: paper.updated_at.toISOString(),
        ...transfers,
      };
    });
  }

  async generateTransfer(
    paperId: number,
    options: GenerateTransferOptions,
  ): Promise<GenerateTransferResponse> {
    if (options.skipAuthorization === true) {
      if (options.tx) {
        return this.generateInternal(paperId, options.tx);
      }
      return runSerializableTransaction(this.prisma, (t) =>
        this.generateInternal(paperId, t),
      );
    }

    const expectedUpdatedAt = options.expectedUpdatedAt;
    const actorId = options.actorId;

    return runTransactionSave(this.prisma, {
      loadContext: async (t) => {
        const paper = await this.repository.findOrderPaperById(paperId, t);
        if (!paper) {
          throw new NotFoundException(
            DISTRIBUTOR_TRANSFER_ERRORS.ORDER_PAPER_NOT_FOUND,
          );
        }
        if (!this.workflowState.canEditDistributorTransfers(paper.status)) {
          throw new BadRequestException(
            DISTRIBUTOR_TRANSFER_ERRORS.GENERATE_NOT_ALLOWED,
          );
        }
        // G-1 / A2: an omitted token is 400 with the BASE message, never
        // defaulted or reported as an invalid date.
        if ((expectedUpdatedAt as string | null | undefined) === undefined) {
          throw new BadRequestException(EXPECTED_UPDATED_AT_REQUIRED_MESSAGE);
        }
        // G-1 / DTF-1: a stale token is 409 even when the computed output is
        // a no-op (compare is read-only here). A bad token is 400.
        const expected = optimisticConcurrency.assertTokenMatches(
          paper.updated_at,
          expectedUpdatedAt,
          { mismatch: () => new ConflictException(STALE_DATA_MESSAGE) },
        );
        const computed = await this.computePlan(paper.id, t);
        return { paper, expected, ...computed };
      },
      plan: ({ paper, planned }, t) => ({
        changed: planned.diff.changed,
        write: async () => {
          await this.repository.replaceDistributorTransfers(
            paper.id,
            planned.transfers,
            t,
            planned.diff,
          );
        },
        // DTF-4: manual generate audits the real write in the same tx.
        audit: {
          entity: 'distributor_transfer',
          paperId,
          action: AUDIT_ACTIONS.DISTRIBUTOR_TRANSFER_GENERATED,
          userId: actorId,
          details: {
            created: planned.diff.toInsert.length,
            updated: planned.diff.toUpdate.length,
            deleted: planned.diff.toDelete.length,
          },
        },
      }),
      currentToken: ({ paper }) => paper.updated_at,
      advanceToken: async ({ expected }, t) => {
        if (expected === null) {
          throw new ConflictException(STALE_DATA_MESSAGE);
        }
        const touch = await this.repository.touchOrderPaperIfTokenMatches(
          paperId,
          expected,
          t,
        );
        if (touch.count !== 1) {
          throw new ConflictException(STALE_DATA_MESSAGE);
        }
        return touch.touchedAt;
      },
      buildResponse: ({ paper, grids }, result) =>
        this.buildResponse(paper, grids, result),
    });
  }

  /**
   * DTF-2: internal finalize path. No status check, no token check, no audit.
   * Unchanged output writes nothing (DTF-5).
   */
  private async generateInternal(
    paperId: number,
    t: PrismaOrTransaction,
  ): Promise<GenerateTransferResponse> {
    const paper = await this.repository.findOrderPaperById(paperId, t);
    if (!paper) {
      throw new NotFoundException(
        DISTRIBUTOR_TRANSFER_ERRORS.ORDER_PAPER_NOT_FOUND,
      );
    }

    const computed = await this.computePlan(paper.id, t);

    if (!computed.planned.diff.changed) {
      return this.buildResponse(paper, computed.grids, {
        success: true,
        changed: false,
        token: paper.updated_at.toISOString(),
      });
    }

    await this.repository.replaceDistributorTransfers(
      paper.id,
      computed.planned.transfers,
      t,
      computed.planned.diff,
    );

    return this.buildResponse(paper, computed.grids, {
      success: true,
      changed: true,
      token: paper.updated_at.toISOString(),
    });
  }

  /** DTF-1 / DTF-2: both paths compute the transfer set through here. */
  private async computePlan(paperId: number, t: PrismaOrTransaction) {
    const sourceItems = await this.repository.getTransferSourceItems(
      paperId,
      t,
    );
    const summaries = this.builder.buildTransferSummary(sourceItems);
    const transferRules = await this.repository.findTransferRules(t);
    this.validation.validateTransferRules(summaries, transferRules);
    const transfers = this.builder.buildTransferEntities(paperId, summaries);
    const diff = await this.repository.planDistributorTransferDiff(
      paperId,
      transfers,
      t,
    );
    const grids = this.builder.buildTransferGrids(summaries);
    return { planned: { transfers, diff }, grids };
  }

  private buildResponse(
    paper: { updated_at: Date; [key: string]: unknown },
    grids: Record<string, unknown>,
    result: { success: boolean; changed: boolean; token: string | null },
  ): GenerateTransferResponse {
    const token = result.token ?? paper.updated_at.toISOString();
    const tokenDate = new Date(token);
    return {
      success: true,
      changed: result.changed,
      token,
      paper: result.changed ? { ...paper, updated_at: tokenDate } : paper,
      distributorTransferUpdatedAt: token,
      ...grids,
    };
  }
}
