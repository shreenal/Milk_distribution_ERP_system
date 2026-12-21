import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ClientTraysRepository } from './client-trays.repository.js';
import { ClientTraysBuilder } from './client-trays.builder.js';
import { SaveTrayReturnDto } from './dto/save-trays-entries.dto.js';
import {
  CLIENT_TRAY_ERROR_MESSAGES,
  CLIENT_TRAY_SUCCESS_MESSAGES,
  MAX_RECALCULATION_RANGE_DAYS,
  STALE_DATA_MESSAGE,
} from './client-trays.constants.js';
import { TransactionClient } from '../../../types/transaction.types.js';
import { WorkflowStateService } from '../workflow/workflow-state.service.js';
import { WorkflowBuilder } from '../workflow/workflow.builder.js';
import {
  TrayCalculationService,
  type ClientTrayLedgerLine,
} from '../../../common/calculators/tray-calculation.service.js';
import { ClientTraysValidationService } from './services/client-trays-validation.service.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { runSerializableTransaction } from '../../../common/transactions/transaction-runner.js';
import { runTransactionSave } from '../../../common/transactions/transaction-save-pipeline.js';
import { optimisticConcurrency } from '../../../common/transactions/optimistic-concurrency.service.js';
import { AUDIT_ACTIONS } from '../../../common/audit/audit-actions.constants.js';
import {
  buildClientTrayKey,
  parseClientTrayKey,
} from '../../../common/utils/client-tray-key.util.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
import { PROPAGATION_OUTBOX_TYPES } from '../propagation-queue/propagation-queue.constants.js';
import { validateRecalculationRange } from '../../../common/dto/date-range.dto.js';
import { isDerivedLedgerUnchanged } from '../../../common/transactions/strategies/derived-ledger.strategy.js';
import { ClientTraysPropagationService } from './services/client-trays-propagation.service.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';

@Injectable()
export class ClientTraysService {
  private readonly logger = new Logger(ClientTraysService.name);

  constructor(
    private readonly clienttraysRepository: ClientTraysRepository,

    private readonly clienttraysBuilder: ClientTraysBuilder,

    private readonly trayCalculationService: TrayCalculationService,

    private readonly workflowStateService: WorkflowStateService,

    private readonly workflowBuilder: WorkflowBuilder,

    private readonly clienttraysValidationService: ClientTraysValidationService,

    private readonly propagationOutboxRepository: PropagationOutboxRepository,

    private readonly clientTraysPropagationService: ClientTraysPropagationService,

    private readonly prisma: PrismaService,
  ) {}

  /**
   * Calculates the sheet's ledger from live data: previous sheet's closing
   * (opening), order lines (taken) and stored returns. This is the single
   * source for both the grid and save validation.
   */
  private async loadSheetLedger(
    sheetId: number,
    t: TransactionClient,
    keepPositiveReturns = false,
  ) {
    const sheet = await this.clienttraysRepository.findSheetById(sheetId, t);

    if (!sheet) {
      throw new NotFoundException(CLIENT_TRAY_ERROR_MESSAGES.SHEET_NOT_FOUND);
    }

    const [
      sheetItems,
      trayRules,
      trayTypes,
      trayTransactions,
      openingBalances,
    ] = await Promise.all([
      this.clienttraysRepository.getSheetItems(sheet.id, t),
      this.clienttraysRepository.getProductTrayRules(t),
      this.clienttraysRepository.getAllTrayTypes(t),
      this.clienttraysRepository.getTrayTransactions(sheet.id, t),
      this.clienttraysRepository.getOpeningBalances(
        sheet.group_id,
        sheet.order_paper.sale_date,
        t,
      ),
    ]);

    // Ordered quantities until the morning delivered quantities are saved in
    // Orders; delivered quantities after that.
    const useOrderedQuantity =
      this.workflowStateService.resolveUseOrderedQuantity(
        sheet.order_paper.status,
        sheet.order_morning_entry_saved_at !== null,
      );

    // B10: a no-operation sheet has no taken trays.
    const takenByKey = this.trayCalculationService.buildTakenMap(
      sheet.no_operation ? [] : sheetItems,
      trayRules,
      useOrderedQuantity,
    );

    const returnedByKey = new Map<string, number | null>(
      trayTransactions.map((row) => [
        buildClientTrayKey({
          clientId: row.client_id,
          trayTypeId: row.tray_type_id,
          category: row.category,
        }),
        row.trays_returned,
      ]),
    );

    const ledgerLines = this.trayCalculationService.buildClientTrayLedger(
      openingBalances,
      takenByKey,
      returnedByKey,
      keepPositiveReturns,
    );

    // Names are needed for every client that can appear, whether or not they
    // are still active or still in this group (decisions 8 and 14).
    const clientIds = new Set<number>([
      ...sheetItems.map((item) => item.client_id),
      ...[...openingBalances.keys()].map(
        (key) => parseClientTrayKey(key).clientId,
      ),
      ...trayTransactions.map((row) => row.client_id),
    ]);

    const clients = await this.clienttraysRepository.getClientsByIds(
      [...clientIds],
      t,
    );

    return {
      sheet,
      trayTypes,
      clients,
      trayTransactions,
      openingBalances,
      takenByKey,
      returnedByKey,
      ledgerLines,
    };
  }

  async getTraySheetService(sheetId: number, tx?: TransactionClient) {
    const run = async (t: TransactionClient) => {
      const ledger = await this.loadSheetLedger(sheetId, t, true);

      const workflow = this.workflowBuilder.buildTraysWorkflow(
        ledger.sheet.order_paper.status,
      );

      const trayBilling = this.clienttraysBuilder.buildTrayBilling({
        clients: ledger.clients,
        trayTypes: ledger.trayTypes,
        ledgerLines: ledger.ledgerLines,
      });

      return {
        sheet: ledger.sheet,
        workflow,
        ...trayBilling,
      };
    };
    return tx ? run(tx) : runReadSnapshot(this.prisma, run);
  }

  // CT-5.14: the save is a no-op when the ledger it would write is exactly the
  // one already stored (same rows, same opening, taken, returned and closing).
  // A stored return of null counts as different from 0 (CT-4.6 stores 0).
  private isLedgerUnchanged(
    stored: Awaited<ReturnType<ClientTraysRepository['getTrayTransactions']>>,
    lines: ClientTrayLedgerLine[],
  ): boolean {
    return isDerivedLedgerUnchanged(
      stored,
      lines,
      (row) =>
        buildClientTrayKey({
          clientId: row.client_id,
          trayTypeId: row.tray_type_id,
          category: row.category,
        }),
      (line) => buildClientTrayKey(line),
      (row, line) =>
        row.opening_balance === line.opening &&
        row.trays_taken === line.taken &&
        row.trays_returned === line.returned &&
        row.closing_balance === line.closing,
    );
  }

  async saveTrayEntriesService(
    sheetId: number,
    entries: SaveTrayReturnDto[],
    expectedUpdatedAt: string | null,
    // CT-15.5: true only from the admin reconciliation route, where inactive
    // tray types (and only those) can be changed.
    options: { reconcileInactive?: boolean; actorId: number },
  ) {
    // Request-shape checks run before the transaction starts.
    this.clienttraysValidationService.validateNoDuplicateEntries(entries);

    return runTransactionSave(this.prisma, {
      loadContext: async (tx) => {
        const sheet = await this.clienttraysRepository.findSheetById(
          sheetId,
          tx,
        );
        if (!sheet) {
          throw new NotFoundException(
            CLIENT_TRAY_ERROR_MESSAGES.SHEET_NOT_FOUND,
          );
        }
        if (sheet.no_operation) {
          throw new BadRequestException(
            CLIENT_TRAY_ERROR_MESSAGES.NO_OPERATION_SHEET,
          );
        }
        const status = sheet.order_paper.status;
        if (!this.workflowStateService.canEditClientTrays(status)) {
          throw new BadRequestException(
            CLIENT_TRAY_ERROR_MESSAGES.TRAY_EDIT_NOT_ALLOWED,
          );
        }
        // G-1: one shared compare, in the position this module already used.
        const expected = optimisticConcurrency.assertTokenMatches(
          sheet.client_trays_updated_at,
          expectedUpdatedAt,
          {
            invalidMessage:
              CLIENT_TRAY_ERROR_MESSAGES.INVALID_EXPECTED_UPDATED_AT,
            mismatch: () => new ConflictException(STALE_DATA_MESSAGE),
          },
        );

        const ledger = await this.loadSheetLedger(sheetId, tx, true);
        this.clienttraysValidationService.validateReturnEntries(
          entries,
          ledger.ledgerLines,
          ledger.trayTypes,
          ledger.clients,
          options.reconcileInactive === true,
        );

        const returnedByKey = new Map<string, number | null>();
        for (const line of ledger.ledgerLines) {
          returnedByKey.set(buildClientTrayKey(line), line.returned ?? 0);
        }
        for (const entry of entries) {
          returnedByKey.set(buildClientTrayKey(entry), entry.returned);
        }

        await this.clientTraysPropagationService.assertNoReturnConflicts(
          ledger.openingBalances,
          ledger.takenByKey,
          returnedByKey,
          sheet.order_paper.sale_date,
          tx,
        );

        const lines = this.trayCalculationService.buildClientTrayLedger(
          ledger.openingBalances,
          ledger.takenByKey,
          returnedByKey,
        );
        return { sheet, ledger, lines, expected, status };
      },
      plan: ({ sheet, ledger, lines, status }, tx) => {
        // CT-5.14: unchanged ledger is a no-op; no write, no token advance.
        if (this.isLedgerUnchanged(ledger.trayTransactions, lines)) {
          return { changed: false, write: async () => {} };
        }
        return {
          changed: true,
          // D1: every real save writes an audit row.
          audit: {
            entity: 'order_sheet',
            entityId: sheetId,
            paperId: sheet.order_paper_id,
            action: AUDIT_ACTIONS.CLIENT_TRAYS_SAVED,
            userId: options.actorId,
            details: {
              entries: entries.map((e) => ({
                clientId: e.clientId,
                trayTypeId: e.trayTypeId,
                category: e.category,
                returned: e.returned,
              })),
            },
          },
          write: async () => {
            await this.clienttraysRepository.replaceTrayTransactions(
              sheetId,
              lines.map((line) =>
                this.trayCalculationService.toTransactionEntry(sheetId, line),
              ),
              tx,
            );
            // CT-15.1 / Decision 25: forward conflicts and cascade enqueue.
            await this.clientTraysPropagationService.assertNoForwardReturnConflicts(
              sheetId,
              tx,
            );
            if (this.workflowStateService.queuesCascadeOnCorrection(status)) {
              await this.propagationOutboxRepository.enqueue(
                PROPAGATION_OUTBOX_TYPES.CLIENT_TRAYS_CASCADE_FROM_SHEET,
                sheet.order_paper_id,
                sheetId,
                tx,
              );
            }
          },
        };
      },
      currentToken: ({ sheet }) => sheet.client_trays_updated_at,
      advanceToken: async ({ expected }, tx) => {
        const touch =
          await this.clienttraysRepository.touchClientTraysIfTokenMatches(
            sheetId,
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
        message: CLIENT_TRAY_SUCCESS_MESSAGES.TRAY_RETURNS_SAVED,
        clientTraysUpdatedAt: result.token,
      }),
    });
  }

  /**
   * Decisions 26 and 27: administrative recalculation over a sale-date
   * window. Each paper in the window gets the existing forward propagation
   * job (full recalculation of its sheets, then opening/closing updates for
   * every later sheet of the same group), so it runs in the background in
   * resumable chunks. Progress and failures show up in the existing
   * propagation status endpoints.
   */
  async requestRangeRecalculationService(fromDate: string, toDate: string) {
    const { from, to } = validateRecalculationRange(
      fromDate,
      toDate,
      MAX_RECALCULATION_RANGE_DAYS,
      {
        invalidRange: CLIENT_TRAY_ERROR_MESSAGES.INVALID_DATE_RANGE,
        dateOrder: CLIENT_TRAY_ERROR_MESSAGES.DATE_RANGE_ORDER,
        tooLong: CLIENT_TRAY_ERROR_MESSAGES.DATE_RANGE_TOO_LONG,
      },
    );

    const papers = await this.clienttraysRepository.findPapersBySaleDateRange(
      from,
      to,
    );

    // CT-15.3: each queued job is one tracked operation. Its id is returned so
    // the run can be followed through the existing propagation status
    // (GET /papers/:id/propagation), including any failure and its reason.
    // G-2: serializable so two concurrent admin calls cannot both create a
    // PENDING row for the same paper.
    const operations = await runSerializableTransaction(
      this.prisma,
      async (tx) => {
        const queued: { paperId: number; operationId: number }[] = [];

        for (const paper of papers) {
          const row = await this.propagationOutboxRepository.enqueue(
            PROPAGATION_OUTBOX_TYPES.CLIENT_TRAYS_FORWARD,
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
      `Client trays recalculation queued for ${operations.length} paper(s), ${fromDate} to ${toDate}`,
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
