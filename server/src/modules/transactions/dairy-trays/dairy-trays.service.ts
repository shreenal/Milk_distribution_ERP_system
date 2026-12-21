import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { DairyTraysValidationService } from './services/dairy-trays-validation.service.js';
import { DairyTraysLedgerService } from './services/dairy-trays-ledger.service.js';
import { DairyTraysBuilder } from './dairy-trays.builder.js';
import { DairyTraysRepository } from './dairy-trays.repository.js';
import { WorkflowStateService } from '../workflow/workflow-state.service.js';
import { SaveDairyTrayEntriesDto } from './dto/save-dairy-tray-entries.dto.js';
import { WorkflowBuilder } from '../workflow/workflow.builder.js';
import { DairyTraysPropagationService } from './services/dairy-trays-propagation.service.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

import { runSerializableTransaction } from '../../../common/transactions/transaction-runner.js';
import { runTransactionSave } from '../../../common/transactions/transaction-save-pipeline.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';
import { optimisticConcurrency } from '../../../common/transactions/optimistic-concurrency.service.js';
import { AUDIT_ACTIONS } from '../../../common/audit/audit-actions.constants.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
import { PROPAGATION_OUTBOX_TYPES } from '../propagation-queue/propagation-queue.constants.js';
import { validateRecalculationRange } from '../../../common/dto/date-range.dto.js';
import {
  DAIRY_TRAYS_ERROR_MESSAGES as MSG,
  DAIRY_TRAY_TRACKING_SUCCESS_MESSAGES,
  MAX_RECALCULATION_RANGE_DAYS,
  STALE_DATA_MESSAGE,
} from './dairy-trays.constants.js';
import { buildDairyTrayKey } from './dairy-trays.util.js';

@Injectable()
export class DairyTraysService {
  private readonly logger = new Logger(DairyTraysService.name);

  constructor(
    private readonly dairyTraysRepository: DairyTraysRepository,
    private readonly dairytraysBuilder: DairyTraysBuilder,
    private readonly dairytraysValidationService: DairyTraysValidationService,
    private readonly ledgerService: DairyTraysLedgerService,
    private readonly workflowStateService: WorkflowStateService,
    private readonly workflowBuilder: WorkflowBuilder,
    private readonly dairyTraysPropagationService: DairyTraysPropagationService,
    private readonly propagationOutboxRepository: PropagationOutboxRepository,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * DT-3: strictly read-only. It never creates the dairy tray header (DT-3.3);
   * with no header the grid is still calculated live and the token is null.
   */
  async getDairyTrayGrid(paperId: number) {
    return runReadSnapshot(this.prisma, async (tx) => {
      const paper = await this.dairyTraysRepository.findPaperById(paperId, tx);

      if (!paper) {
        throw new NotFoundException(MSG.PAPER_NOT_FOUND);
      }

      const dairyTrayPaper =
        await this.dairyTraysRepository.findDairyTrayPaperByOrderPaperId(
          paperId,
          tx,
        );

      const ledger = await this.ledgerService.loadLedger(
        paper,
        dairyTrayPaper?.id ?? null,
        tx,
      );

      const workflow = this.workflowBuilder.buildDairyTrayTrackingWorkflow(
        paper.status,
      );

      const grid = this.dairytraysBuilder.buildDairyTrayGrid({
        vehicles: ledger.vehicles,
        trayTypes: ledger.trayTypes,
        ledgerLines: ledger.lines,
      });

      return {
        paper,
        workflow,
        // DT-9.1: the header's own token. Send it back as expectedUpdatedAt.
        dairyTraysUpdatedAt: dairyTrayPaper?.updated_at.toISOString() ?? null,
        ...grid,
      };
    });
  }

  /**
   * DT-5: order of checks inside the transaction:
   * paper exists (404) -> status allows editing (400) -> header exists (400)
   * -> token (409) -> entries validated against the server's own ledger (400)
   * -> no conflicting stored return anywhere (409) -> unchanged? return the
   * current token (DT-5.13) -> advance token -> write -> on a REOPENED paper,
   * forward conflict check (409) and a queued cascade.
   *
   * `reconcileInactive` is true only from the admin route (DT-5.11).
   */
  async saveDairyTrayEntries(
    paperId: number,
    dto: SaveDairyTrayEntriesDto,
    options: { reconcileInactive?: boolean; actorId: number },
  ) {
    // Request-shape checks run before the transaction starts (DT-4.7).
    this.dairytraysValidationService.validateNoDuplicateEntries(dto.entries);

    return runTransactionSave(this.prisma, {
      loadContext: async (tx) => {
        const paper = await this.dairyTraysRepository.findPaperById(
          paperId,
          tx,
        );
        if (!paper) {
          throw new NotFoundException(MSG.PAPER_NOT_FOUND);
        }
        if (!this.workflowStateService.canEditDairyTrays(paper.status)) {
          throw new BadRequestException(MSG.EDIT_NOT_ALLOWED);
        }
        const dairyTrayPaper =
          await this.dairyTraysRepository.findDairyTrayPaperByOrderPaperId(
            paperId,
            tx,
          );
        if (!dairyTrayPaper) {
          throw new BadRequestException(MSG.DAIRY_TRAY_PAPER_NOT_FOUND);
        }
        // G-1: one shared compare, in the position this module already used.
        // The stored token is never null, so an explicit null is always 409.
        const expected = optimisticConcurrency.assertTokenMatches(
          dairyTrayPaper.updated_at,
          dto.expectedUpdatedAt,
          {
            invalidMessage: MSG.INVALID_EXPECTED_UPDATED_AT,
            mismatch: () => new ConflictException(STALE_DATA_MESSAGE),
            allowExplicitNull: false,
          },
        )!;

        const ledger = await this.ledgerService.loadLedger(
          paper,
          dairyTrayPaper.id,
          tx,
        );
        this.dairytraysValidationService.validateReturnEntries(
          dto.entries,
          ledger,
          options.reconcileInactive === true,
        );
        const returnedByKey = new Map(ledger.returnedByKey);
        for (const entry of dto.entries) {
          returnedByKey.set(buildDairyTrayKey(entry), entry.returned);
        }
        await this.ledgerService.assertNoReturnConflicts(
          ledger.openingBalances,
          ledger.takenByKey,
          returnedByKey,
          paper.sale_date,
          tx,
        );
        const lines = this.ledgerService.buildLedger(
          ledger.openingBalances,
          ledger.takenByKey,
          returnedByKey,
        );
        return { paper, dairyTrayPaper, ledger, lines, expected };
      },
      plan: ({ paper, dairyTrayPaper, ledger, lines }, tx) => {
        if (!this.ledgerService.hasLedgerChanged(ledger.stored, lines)) {
          return { changed: false, write: async () => {} };
        }
        return {
          changed: true,
          audit: {
            entity: 'dairy_tray_paper',
            entityId: dairyTrayPaper.id,
            paperId: paper.id,
            action: AUDIT_ACTIONS.DAIRY_TRAYS_SAVED,
            userId: options.actorId,
            details: {
              entries: dto.entries.map((e) => ({
                vehicleId: e.vehicleId,
                trayTypeId: e.trayTypeId,
                deliverySession: e.deliverySession,
                returned: e.returned,
              })),
            },
          },
          write: async () => {
            await this.dairyTraysRepository.replaceTrayTransactions(
              dairyTrayPaper.id,
              lines.map((line) =>
                this.ledgerService.toTransactionInput(dairyTrayPaper.id, line),
              ),
              tx,
            );
            await this.dairyTraysPropagationService.assertNoForwardReturnConflicts(
              paper.id,
              tx,
            );
            if (
              this.workflowStateService.queuesCascadeOnCorrection(paper.status)
            ) {
              await this.propagationOutboxRepository.enqueue(
                PROPAGATION_OUTBOX_TYPES.DAIRY_TRAYS_FORWARD,
                paper.id,
                null,
                tx,
              );
            }
          },
        };
      },
      currentToken: ({ dairyTrayPaper }) => dairyTrayPaper.updated_at,
      advanceToken: async ({ dairyTrayPaper, expected }, tx) => {
        const touch =
          await this.dairyTraysRepository.touchDairyTrayPaperIfTokenMatches(
            dairyTrayPaper.id,
            expected,
            tx,
          );
        if (touch.count !== 1) {
          throw new ConflictException(STALE_DATA_MESSAGE);
        }
        return touch.touchedAt;
      },
      buildResponse: (_context, result) => ({
        success: true,
        changed: result.changed,
        token: result.token,
        message: DAIRY_TRAY_TRACKING_SUCCESS_MESSAGES.TRAY_RETURNS_SAVED,
        dairyTraysUpdatedAt: result.token,
      }),
    });
  }

  /**
   * DT-11: administrative recalculation over a sale-date window. Each paper in
   * the window gets the existing forward propagation job; it runs in the
   * background and is followed through the paper propagation status endpoints.
   */
  async requestRangeRecalculationService(fromDate: string, toDate: string) {
    const { from, to } = validateRecalculationRange(
      fromDate,
      toDate,
      MAX_RECALCULATION_RANGE_DAYS,
      {
        invalidRange: MSG.INVALID_DATE_RANGE,
        dateOrder: MSG.DATE_RANGE_ORDER,
        tooLong: MSG.DATE_RANGE_TOO_LONG,
      },
    );

    const papers = await this.dairyTraysRepository.findPapersBySaleDateRange(
      from,
      to,
    );

    // G-2: serializable so two concurrent admin calls cannot both create a
    // PENDING row for the same paper.
    const operations = await runSerializableTransaction(
      this.prisma,
      async (tx) => {
        const queued: { paperId: number; operationId: number }[] = [];

        for (const paper of papers) {
          const row = await this.propagationOutboxRepository.enqueue(
            PROPAGATION_OUTBOX_TYPES.DAIRY_TRAYS_FORWARD,
            paper.id,
            null,
            tx,
          );
          queued.push({ paperId: paper.id, operationId: row.id });
        }

        return queued;
      },
    );

    this.logger.log(
      `Dairy trays recalculation queued for ${operations.length} paper(s), ${fromDate} to ${toDate}`,
    );

    return {
      success: true,
      changed: operations.length > 0,
      token: null,
      papersQueued: operations.length,
      fromDate,
      toDate,
      operations,
    };
  }
}
