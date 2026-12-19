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
import { recordChange } from '../../../common/audit/change-audit.js';
import { optimisticConcurrency } from '../../../common/transactions/optimistic-concurrency.service.js';
import {
  buildClientTrayKey,
  parseClientTrayKey,
} from '../../../common/utils/client-tray-key.util.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
import { PROPAGATION_OUTBOX_TYPES } from '../propagation-queue/propagation-queue.constants.js';
import { parseStrictDate } from '../paper/paper-date.util.js';
import { ClientTraysPropagationService } from './services/client-trays-propagation.service.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';

const DAY_MS = 24 * 60 * 60 * 1000;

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
    if (stored.length !== lines.length) {
      return false;
    }

    const storedByKey = new Map(
      stored.map((row) => [
        buildClientTrayKey({
          clientId: row.client_id,
          trayTypeId: row.tray_type_id,
          category: row.category,
        }),
        row,
      ]),
    );

    return lines.every((line) => {
      const row = storedByKey.get(buildClientTrayKey(line));

      return (
        row !== undefined &&
        row.opening_balance === line.opening &&
        row.trays_taken === line.taken &&
        row.trays_returned === line.returned &&
        row.closing_balance === line.closing
      );
    });
  }

  private parseExpected(expected: string | null): Date | null {
    return optimisticConcurrency.parseExpectedUpdatedAt(
      expected,
      CLIENT_TRAY_ERROR_MESSAGES.INVALID_EXPECTED_UPDATED_AT,
    );
  }

  async saveTrayEntriesService(
    sheetId: number,
    entries: SaveTrayReturnDto[],
    expectedUpdatedAt: string | null,
    // CT-15.5: true only from the admin reconciliation route, where inactive
    // tray types (and only those) can be changed.
    options: { reconcileInactive?: boolean; actorId?: number | null } = {},
  ) {
    // Request-shape checks run before the transaction starts.
    this.clienttraysValidationService.validateNoDuplicateEntries(entries);
    const expected = this.parseExpected(expectedUpdatedAt);

    const clientTraysUpdatedAt = await runSerializableTransaction(
      this.prisma,
      async (tx) => {
        const sheet = await this.clienttraysRepository.findSheetById(
          sheetId,
          tx,
        );

        if (!sheet) {
          throw new NotFoundException(
            CLIENT_TRAY_ERROR_MESSAGES.SHEET_NOT_FOUND,
          );
        }

        // B10 / F-03: a no-operation route rejects every tray save and
        // reconciliation, before status, token or entry validation.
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

        // Decisions 15-17: sheet-level token, always checked. A missing
        // token never reaches here (DTO) and a stale one is a 409. CT-5.14:
        // this is a read-only comparison, so a save that turns out to change
        // nothing never advances the token. It is advanced (compare and
        // advance in one statement) only once there is something to write.
        if (
          !optimisticConcurrency.tokenMatches(
            sheet.client_trays_updated_at,
            expected,
          )
        ) {
          throw new ConflictException(STALE_DATA_MESSAGE);
        }

        // Everything is validated against the server's own numbers. Display
        // mode (keepPositiveReturns) is always on here so a stranded legacy
        // return reaches the explicit 409 of CT-5.13 below instead of a
        // plain Error (a 500) from the ledger builder.
        const ledger = await this.loadSheetLedger(sheetId, tx, true);

        this.clienttraysValidationService.validateReturnEntries(
          entries,
          ledger.ledgerLines,
          ledger.trayTypes,
          ledger.clients,
          options.reconcileInactive === true,
        );

        // Decision 3: a return that was not entered is zero. Rows already
        // in the ledger get their stored value (or 0); submitted entries
        // override.
        const returnedByKey = new Map<string, number | null>();

        for (const line of ledger.ledgerLines) {
          returnedByKey.set(buildClientTrayKey(line), line.returned ?? 0);
        }

        for (const entry of entries) {
          returnedByKey.set(buildClientTrayKey(entry), entry.returned);
        }

        // CT-5.13: no stored return, in the request or not, may stay above
        // its balance. Refused with the CT-6.6 list; nothing is capped.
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

        // CT-5.14: nothing would change, so nothing is written, the token is
        // not advanced and, on a REOPENED paper, no dry run or cascade runs.
        if (this.isLedgerUnchanged(ledger.trayTransactions, lines)) {
          return sheet.client_trays_updated_at?.toISOString() ?? null;
        }

        const touch =
          await this.clienttraysRepository.touchClientTraysIfTokenMatches(
            sheetId,
            expected,
            tx,
          );

        if (touch.count !== 1) {
          throw new ConflictException(STALE_DATA_MESSAGE);
        }

        await this.clienttraysRepository.replaceTrayTransactions(
          sheetId,
          lines.map((line) =>
            this.trayCalculationService.toTransactionEntry(sheetId, line),
          ),
          tx,
        );
        // D1: every real save writes an audit row.
        await recordChange(tx, {
          entity: 'order_sheet',
          entityId: sheetId,
          paperId: sheet.order_paper_id,
          action: 'CLIENT_TRAYS_SAVED',
          userId: options.actorId ?? null,
          details: {
            entries: entries.map((e) => ({
              clientId: e.clientId,
              trayTypeId: e.trayTypeId,
              category: e.category,
              returned: e.returned,
            })),
          },
        });

        // Decision 25: on a reopened paper, a changed closing balance must
        // reach later sheets. Orders already does this for delivered-
        // quantity corrections (DEP-002); this does the same for returns,
        // through the same outbox and queue.
        // CT-15.1: a higher return lowers every later opening balance.
        // If a later sheet could no longer cover its own returns, this
        // save is refused instead of failing later in the background. Runs
        // in every editable status: a NIGHT_SUBMITTED paper's change would
        // otherwise only surface when an admin finalizes it, days later, and
        // block the next paper's finalize (PA-8.4).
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

        // Decision 16: the caller needs the new token to save again.
        return touch.touchedAt.toISOString();
      },
    );

    return {
      success: true,
      message: CLIENT_TRAY_SUCCESS_MESSAGES.TRAY_RETURNS_SAVED,
      clientTraysUpdatedAt,
    };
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
    const from = parseStrictDate(fromDate);
    const to = parseStrictDate(toDate);

    if (!from || !to) {
      throw new BadRequestException(
        CLIENT_TRAY_ERROR_MESSAGES.INVALID_DATE_RANGE,
      );
    }

    if (from.getTime() > to.getTime()) {
      throw new BadRequestException(
        CLIENT_TRAY_ERROR_MESSAGES.DATE_RANGE_ORDER,
      );
    }

    const days = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;

    if (days > MAX_RECALCULATION_RANGE_DAYS) {
      throw new BadRequestException(
        CLIENT_TRAY_ERROR_MESSAGES.DATE_RANGE_TOO_LONG(
          MAX_RECALCULATION_RANGE_DAYS,
        ),
      );
    }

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

    return { papersQueued: operations.length, fromDate, toDate, operations };
  }
}
