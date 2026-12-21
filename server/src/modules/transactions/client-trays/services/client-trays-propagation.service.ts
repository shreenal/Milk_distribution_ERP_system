import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';

import { ClientTraysRepository } from '../client-trays.repository.js';
import { TrayCalculationService } from '../../../../common/calculators/tray-calculation.service.js';
import { WorkflowStateService } from '../../workflow/workflow-state.service.js';
import {
  buildClientTrayKey,
  parseClientTrayKey,
} from '../../../../common/utils/client-tray-key.util.js';
import { recordChange } from '../../../../common/audit/change-audit.js';
import { AUDIT_ACTIONS } from '../../../../common/audit/audit-actions.constants.js';
import { isDerivedLedgerUnchanged } from '../../../../common/transactions/strategies/derived-ledger.strategy.js';
import {
  ReturnConflict,
  type ClientTrayLedgerLine,
} from '../../../../common/calculators/tray-calculation.service.js';
import { CLIENT_TRAY_ERROR_MESSAGES } from '../client-trays.constants.js';

@Injectable()
export class ClientTraysPropagationService {
  constructor(
    private readonly clientTraysRepository: ClientTraysRepository,
    private readonly trayCalculationService: TrayCalculationService,
    private readonly workflowState: WorkflowStateService,
  ) {}

  async recalculateFromSheet(
    sheetId: number,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    await this.recalculateSheet(sheetId, tx);
  }

  async cascadeForwardChunk(
    startSheetId: number,
    resumeFromSheetId: number | null,
    chunkSize: number,
    tx: Prisma.TransactionClient,
  ): Promise<{ done: boolean; resumeFromSheetId?: number }> {
    const startSheet = await this.clientTraysRepository.findSheetById(
      startSheetId,
      tx,
    );

    if (!startSheet) {
      throw new NotFoundException(`Order sheet ${startSheetId} not found`);
    }

    let currentSheetId: number | null =
      resumeFromSheetId ??
      (
        await this.clientTraysRepository.getNextSheet(
          startSheet.group_id,
          startSheet.order_paper.sale_date,
          tx,
        )
      )?.id ??
      null;

    let steps = 0;

    while (currentSheetId !== null) {
      await this.cascadeOpeningBalance(
        currentSheetId,
        tx,
        startSheet.order_paper_id,
      );
      steps++;

      const sheet = await this.clientTraysRepository.findSheetById(
        currentSheetId,
        tx,
      );
      const next = await this.clientTraysRepository.getNextSheet(
        sheet!.group_id,
        sheet!.order_paper.sale_date,
        tx,
      );

      if (steps >= chunkSize && next) {
        return { done: false, resumeFromSheetId: next.id };
      }

      currentSheetId = next?.id ?? null;
    }

    return { done: true };
  }

  private async recalculateSheet(
    sheetId: number,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const sheet = await this.clientTraysRepository.findSheetById(sheetId, tx);

    if (!sheet) {
      throw new NotFoundException(`Order sheet ${sheetId} not found`);
    }

    // B10 / F-03: a no-operation sheet keeps its historical ledger untouched.
    if (sheet.no_operation) {
      return;
    }

    const sheetItems = await this.clientTraysRepository.getSheetItems(
      sheetId,
      tx,
    );

    const trayRules = await this.clientTraysRepository.getProductTrayRules(tx);

    const existingTransactions =
      await this.clientTraysRepository.getTrayTransactions(sheetId, tx);

    /*
     * Opening balance comes from the previous sheet's
     * closing balance.
     */
    const openingBalances = await this.clientTraysRepository.getOpeningBalances(
      sheet.group_id,
      sheet.order_paper.sale_date,
      tx,
    );

    /*
     * Existing returned quantities are manual data.
     *
     * Propagation must preserve them and only recalculate:
     * - opening_balance
     * - trays_taken
     * - closing_balance
     */
    const returnedByKey = new Map<string, number | null>(
      existingTransactions.map((transaction) => [
        buildClientTrayKey({
          clientId: transaction.client_id,
          trayTypeId: transaction.tray_type_id,
          category: transaction.category,
        }),
        transaction.trays_returned,
      ]),
    );

    /*
     * Calculate trays taken from order quantities / delivered
     * quantities.
     *
     * DRAFT:
     *   ordered_qty
     *
     * Everything after DRAFT:
     *   delivered_qty
     */
    const useOrderedQuantity = this.workflowState.resolveUseOrderedQuantity(
      sheet.order_paper.status,
      sheet.order_morning_entry_saved_at !== null,
    );

    const takenByKey = this.trayCalculationService.buildTakenMap(
      sheetItems,
      trayRules,
      useOrderedQuantity,
    );

    // CT-15.1 / CT-15.2: if the corrected quantities cannot cover the
    // returns already recorded, stop here. Returns are not capped and rows
    // that still carry a return are not deleted.
    await this.assertNoReturnConflicts(
      openingBalances,
      takenByKey,
      returnedByKey,
      sheet.order_paper.sale_date,
      tx,
    );

    /*
     * Rows with neither an opening balance nor trays taken are not part of
     * the ledger, so they are deleted here, including when nothing is left.
     */
    const lines = this.trayCalculationService.buildClientTrayLedger(
      openingBalances,
      takenByKey,
      returnedByKey,
    );

    await this.clientTraysRepository.replaceTrayTransactions(
      sheetId,
      lines.map((line) =>
        this.trayCalculationService.toTransactionEntry(sheetId, line),
      ),
      tx,
    );
  }

  private async cascadeOpeningBalance(
    sheetId: number,
    tx: Prisma.TransactionClient,
    triggerPaperId: number,
  ): Promise<void> {
    const sheet = await this.clientTraysRepository.findSheetById(sheetId, tx);
    if (!sheet) {
      throw new NotFoundException(`Order sheet ${sheetId} not found`);
    }

    // B10 / F-03: skip no-operation sheets during a cascade.
    if (sheet.no_operation) {
      return;
    }

    const existingTransactions =
      await this.clientTraysRepository.getTrayTransactions(sheetId, tx);

    const openingBalances = await this.clientTraysRepository.getOpeningBalances(
      sheet.group_id,
      sheet.order_paper.sale_date,
      tx,
    );

    if (existingTransactions.length === 0 && openingBalances.size === 0) {
      return;
    }

    // trays_taken and trays_returned are this sheet's own data and are kept
    // as stored; only the inherited opening balance (and so closing) moves.
    // CT-15.3: the sheet's paper status is deliberately not checked. A
    // correction cascade started from a reopened paper (or by an admin) must
    // reach later FINALIZED sheets too; it only refreshes derived balances,
    // and the outbox row that carries it is the record of the operation.
    const takenByKey = new Map<string, number>();
    const returnedByKey = new Map<string, number | null>();

    for (const transaction of existingTransactions) {
      const key = buildClientTrayKey({
        clientId: transaction.client_id,
        trayTypeId: transaction.tray_type_id,
        category: transaction.category,
      });
      takenByKey.set(key, Number(transaction.trays_taken ?? 0));
      returnedByKey.set(key, transaction.trays_returned);
    }

    await this.assertNoReturnConflicts(
      openingBalances,
      takenByKey,
      returnedByKey,
      sheet.order_paper.sale_date,
      tx,
    );

    const lines = this.trayCalculationService.buildClientTrayLedger(
      openingBalances,
      takenByKey,
      returnedByKey,
    );

    // A cascade over a long backlog visits every later sheet on every
    // finalize; an unchanged sheet is left alone (as the dairy cascade does).
    if (this.isLedgerUnchanged(existingTransactions, lines)) {
      return;
    }

    const changedRows = this.changedLedgerRows(existingTransactions, lines);

    await this.clientTraysRepository.replaceTrayTransactions(
      sheetId,
      lines.map((line) =>
        this.trayCalculationService.toTransactionEntry(sheetId, line),
      ),
      tx,
    );

    // HI Q3: a cascade that changes a FINALIZED paper's ledger writes an audit
    // row in the same transaction, with the trigger paper id and the changed
    // rows (before and after). The outbox row alone is not enough for a
    // closed day.
    if (this.workflowState.isFinalized(sheet.order_paper.status)) {
      await recordChange(tx, {
        entity: 'order_sheet',
        entityId: sheetId,
        paperId: triggerPaperId,
        action: AUDIT_ACTIONS.CLIENT_TRAYS_FINALIZED_LEDGER_CHANGED,
        details: {
          triggerPaperId,
          sheetId,
          finalizedPaperId: sheet.order_paper_id,
          changedRows,
        },
      });
    }
  }

  /** HI Q3: the rows that differ between the stored ledger and the new lines. */
  private changedLedgerRows(
    stored: Awaited<ReturnType<ClientTraysRepository['getTrayTransactions']>>,
    lines: ClientTrayLedgerLine[],
  ) {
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
    const linesByKey = new Map(
      lines.map((line) => [buildClientTrayKey(line), line]),
    );
    const keys = new Set([...storedByKey.keys(), ...linesByKey.keys()]);
    const changed: {
      clientId: number;
      trayTypeId: number;
      category: string;
      before: {
        opening: number;
        taken: number;
        returned: number;
        closing: number;
      } | null;
      after: {
        opening: number;
        taken: number;
        returned: number;
        closing: number;
      } | null;
    }[] = [];

    for (const key of keys) {
      const row = storedByKey.get(key);
      const line = linesByKey.get(key);
      const unchanged =
        row !== undefined &&
        line !== undefined &&
        row.opening_balance === line.opening &&
        row.trays_taken === line.taken &&
        row.trays_returned === line.returned &&
        row.closing_balance === line.closing;
      if (unchanged) continue;

      const { clientId, trayTypeId, category } = parseClientTrayKey(key);
      changed.push({
        clientId,
        trayTypeId,
        category,
        before: row
          ? {
              opening: row.opening_balance,
              taken: row.trays_taken,
              returned: row.trays_returned,
              closing: row.closing_balance,
            }
          : null,
        after: line
          ? {
              opening: line.opening,
              taken: line.taken,
              returned: line.returned,
              closing: line.closing,
            }
          : null,
      });
    }

    return changed;
  }

  // Same comparison as ClientTraysService.isLedgerUnchanged (CT-5.14): same
  // rows, same opening, taken, returned and closing.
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

  /**
   * CT-15.1: dry run of the forward cascade. Walks the later sheets of the
   * same group in memory, using the same rules as cascadeOpeningBalance, and
   * throws if any of them would be left with returns above its balance. The
   * caller runs it inside the same transaction as the change that started
   * the cascade, so a conflicting change is rolled back instead of failing
   * later in the background.
   *
   * The start sheet must already hold its new stored values.
   */
  async assertNoForwardReturnConflicts(
    startSheetId: number,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const startSheet = await this.clientTraysRepository.findSheetById(
      startSheetId,
      tx,
    );

    if (!startSheet) {
      throw new NotFoundException(`Order sheet ${startSheetId} not found`);
    }

    const later = await this.clientTraysRepository.getLaterSheetsWithLedger(
      startSheet.group_id,
      startSheet.order_paper.sale_date,
      tx,
    );

    if (later.length === 0) {
      return;
    }

    // Balances carried into the first later sheet. Updated as the walk goes.
    const carried = await this.clientTraysRepository.getOpeningBalances(
      startSheet.group_id,
      later[0].order_paper.sale_date,
      tx,
    );

    for (const next of later) {
      const stored = next.client_tray_transaction;

      const takenByKey = new Map<string, number>();
      const returnedByKey = new Map<string, number | null>();

      for (const transaction of stored) {
        const key = buildClientTrayKey({
          clientId: transaction.client_id,
          trayTypeId: transaction.tray_type_id,
          category: transaction.category,
        });
        takenByKey.set(key, Number(transaction.trays_taken ?? 0));
        returnedByKey.set(key, transaction.trays_returned);
      }

      await this.assertNoReturnConflicts(
        carried,
        takenByKey,
        returnedByKey,
        next.order_paper.sale_date,
        tx,
      );

      const lines = this.trayCalculationService.buildClientTrayLedger(
        carried,
        takenByKey,
        returnedByKey,
      );

      for (const line of lines) {
        const key = buildClientTrayKey(line);

        if (line.closing !== 0) {
          carried.set(key, line.closing);
        } else {
          carried.delete(key);
        }
      }
    }
  }

  // Public since CT-5.13: the tray save uses the same check (and the same
  // CT-6.6 message list) as the background jobs.
  async assertNoReturnConflicts(
    opening: Map<string, number>,
    taken: Map<string, number>,
    returned: Map<string, number | null>,
    saleDate: Date,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const conflicts: ReturnConflict[] =
      this.trayCalculationService.findReturnConflicts(opening, taken, returned);

    if (conflicts.length === 0) {
      return;
    }

    const [clients, trayTypes] = await Promise.all([
      this.clientTraysRepository.getClientsByIds(
        [...new Set(conflicts.map((c) => c.clientId))],
        tx,
      ),
      this.clientTraysRepository.getAllTrayTypes(tx),
    ]);

    const clientName = new Map(clients.map((c) => [c.id, c.name]));
    const trayLabel = new Map(
      trayTypes.map((t) => [t.id, `${t.master_brand.name} ${t.color} tray`]),
    );
    const date = saleDate.toISOString().slice(0, 10);

    throw new ConflictException({
      message: CLIENT_TRAY_ERROR_MESSAGES.RETURN_DISCREPANCY,
      code: 'RETURN_CONFLICT',
      details: conflicts.map((c) =>
        CLIENT_TRAY_ERROR_MESSAGES.RETURN_DISCREPANCY_DETAIL(
          date,
          clientName.get(c.clientId) ?? `#${c.clientId}`,
          trayLabel.get(c.trayTypeId) ?? `tray type ${c.trayTypeId}`,
          c.returned,
          c.available,
        ),
      ),
    });
  }

  async propagateFromPaperChunk(
    paperId: number,
    resumeFromSheetId: number | null,
    chunkSize: number,
    tx: Prisma.TransactionClient,
  ): Promise<{ done: boolean; resumeFromSheetId?: number }> {
    const startingSheetRefs =
      await this.clientTraysRepository.getSheetsByPaperId(paperId, tx);

    if (startingSheetRefs.length === 0) {
      return { done: true };
    }

    const startingSheets: NonNullable<
      Awaited<ReturnType<typeof this.clientTraysRepository.findSheetById>>
    >[] = [];

    for (const ref of startingSheetRefs) {
      const sheet = await this.clientTraysRepository.findSheetById(ref.id, tx);
      if (sheet) startingSheets.push(sheet);
    }

    let startIndex = 0;
    let cursorSheetId: number | null = null;

    if (resumeFromSheetId !== null) {
      const resumeSheet = await this.clientTraysRepository.findSheetById(
        resumeFromSheetId,
        tx,
      );
      if (resumeSheet) {
        const idx = startingSheets.findIndex(
          (s) => s.group_id === resumeSheet.group_id,
        );
        if (idx >= 0) {
          startIndex = idx;
          cursorSheetId = resumeFromSheetId;
        }
      }
    }

    let steps = 0;

    for (let i = startIndex; i < startingSheets.length; i++) {
      const startSheet = startingSheets[i];
      let currentSheetId: number | null;

      if (cursorSheetId !== null) {
        // Resuming mid-chain: the starting sheet itself was already
        // recalculated in a previous chunk run.
        currentSheetId = cursorSheetId;
        cursorSheetId = null;
      } else {
        await this.recalculateSheet(startSheet.id, tx);
        steps++;

        // if (steps >= chunkSize) {
        //   const next = await this.clientTraysRepository.getNextSheet(
        //     startSheet.group_id,
        //     startSheet.order_paper.sale_date,
        //     tx,
        //   );
        //   return { done: false, resumeFromSheetId: next?.id };
        // }

        const next = await this.clientTraysRepository.getNextSheet(
          startSheet.group_id,
          startSheet.order_paper.sale_date,
          tx,
        );
        if (steps >= chunkSize && next) {
          return { done: false, resumeFromSheetId: next.id };
        }
        currentSheetId = next?.id ?? null;
      }

      while (currentSheetId !== null) {
        await this.cascadeOpeningBalance(currentSheetId, tx, paperId);
        steps++;

        const sheet = await this.clientTraysRepository.findSheetById(
          currentSheetId,
          tx,
        );
        const next = await this.clientTraysRepository.getNextSheet(
          sheet!.group_id,
          sheet!.order_paper.sale_date,
          tx,
        );

        if (steps >= chunkSize && next) {
          return { done: false, resumeFromSheetId: next.id };
        }

        currentSheetId = next?.id ?? null;
      }
    }

    return { done: true };
  }
}
