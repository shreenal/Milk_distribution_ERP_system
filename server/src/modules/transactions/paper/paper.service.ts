import {
  BadRequestException,
  PayloadTooLargeException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DATE_CONFIG,
  ERROR_MESSAGES,
  PAPER_TRANSACTION_TIMEOUT_MS,
  INT32_MAX,
  PAPER_LIST_MAX_PAGE,
  PAPER_EXPORT_HARD_LIMIT,
  PAPER_PROBLEMS_LIST_LIMIT,
  PAPER_STUCK_LIST_LIMIT,
  PAPER_STUCK_MAX_DAYS,
} from './paper.constants.js';
import { PaperValidationService } from './services/paper-validation.service.js';
import { WorkflowStateService } from '../workflow/workflow-state.service.js';
import {
  PaperAuditEntry,
  PaperAuditFilters,
  PaperListFilters,
  PaperRepository,
} from './paper.repository.js';
import {
  OrderPaperStatus,
  PaperAuditAction,
  Prisma,
} from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { DependencyOrchestratorService } from '../dependencies/dependency-orchestrator.service.js';
import {
  DEPENDENCY_MODULES,
  DEPENDENCY_TRIGGERS,
} from '../dependencies/dependency.constant.js';
import { DairyTraysRepository } from '../dairy-trays/dairy-trays.repository.js';
import { runSerializableTransaction } from '../../../common/transactions/transaction-runner.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';
import { WorkflowBuilder } from '../workflow/workflow.builder.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
import { PROPAGATION_OUTBOX_PROBLEM_AFTER_MS } from '../propagation-queue/propagation-queue.constants.js';
import {
  addDaysUtc,
  formatIsoDate,
  getTodayInZone,
  istDayBoundsUtc,
  parseStrictDate,
  resolveGenerationDates,
} from './paper-date.util.js';
import { GeneratePaperDto } from './dto/generate-paper.dto.js';
import { PaperListQueryDto } from './dto/paper-list-query.dto.js';
import { GlobalAuditQueryDto } from './dto/paper-audit-query.dto.js';
import { PropagationProblemsQueryDto } from './dto/propagation-problems-query.dto.js';
import { PaperStuckQueryDto } from './dto/paper-stuck-query.dto.js';
import { parseQueryInt, toCsv } from './paper-query.util.js';
import { SetSheetsNoOperationDto } from './dto/set-sheets-no-operation.dto.js';
import { isUniqueViolation } from '../../../common/transactions/db-errors.js';

export type PaperActor = { id: number; role: string };

type PaperWithSheets = NonNullable<
  Awaited<ReturnType<PaperRepository['findPaperById']>>
>;

const DAY_MS = 24 * 60 * 60 * 1000;

// PA-4.6: the generation race can surface as a unique violation in several
// shapes depending on the driver; same check the repositories use.

@Injectable()
export class PaperService {
  constructor(
    private readonly paperRepository: PaperRepository,
    private readonly paperValidationService: PaperValidationService,
    private readonly workflowState: WorkflowStateService,
    private readonly workflowBuilder: WorkflowBuilder,
    private readonly prisma: PrismaService,
    private readonly dependencyOrchestrator: DependencyOrchestratorService,
    private readonly propagationOutboxRepository: PropagationOutboxRepository,
    private readonly dairyTraysRepository: DairyTraysRepository,
  ) {}

  // PA-10.10: only an ADMIN sees raw error text of a failed propagation.
  private maskPropagation<
    T extends { failures: { last_error: string | null }[] },
  >(summary: T, actor: PaperActor): T {
    if (actor.role === 'ADMIN') return summary;
    return {
      ...summary,
      failures: summary.failures.map((f) => ({ ...f, last_error: null })),
    };
  }

  // PA-5.10: why finalize would be refused because of the PREVIOUS paper.
  // Only meaningful when finalize is the next action.
  private blockedByFor(paper: {
    status: OrderPaperStatus;
    sale_date: Date;
  }): Promise<string | null> {
    return this.workflowState.canFinalize(paper.status)
      ? this.paperValidationService.getPreviousPaperBlock(paper.sale_date)
      : Promise.resolve(null);
  }

  // PA-11.7: the one answer shape of every Paper read and write.
  private async paperView(paper: PaperWithSheets, actor: PaperActor) {
    const [propagation, blockedBy] = await Promise.all([
      this.propagationOutboxRepository.summarizeForPaper(paper.id),
      this.blockedByFor(paper),
    ]);
    return {
      paper,
      workflow: this.workflowBuilder.buildPaperWorkflow(paper.status),
      propagation: this.maskPropagation(propagation, actor),
      blockedBy,
    };
  }

  private assertExpectedStatus(
    actual: OrderPaperStatus,
    expected?: OrderPaperStatus,
  ) {
    if (expected !== undefined && expected !== actual) {
      throw new ConflictException(
        ERROR_MESSAGES.EXPECTED_STATUS_MISMATCH(expected, actual),
      );
    }
  }

  private applyLimit(value: number | undefined, max: number) {
    return value ? Math.min(Math.max(value, 1), max) : max;
  }

  // PA-11.3: every Paper write runs as one serializable transaction. A
  // transaction that times out saved nothing; that is reported as a retryable
  // 409 instead of a generic 500 (all Paper writes, PA-14.2). The three heavy
  // actions pass the longer paper-specific limit.
  private runPaperTransaction<T>(
    run: (tx: Prisma.TransactionClient) => Promise<T>,
    options: { timeoutMs?: number } = {},
  ): Promise<T> {
    // PA-11.3: the timeout-to-409 mapping now lives in runSerializableTransaction.
    return runSerializableTransaction(this.prisma, run, {
      timeoutMs: options.timeoutMs,
    });
  }

  // PA-20: written in the same transaction as the action it records.
  private audit(
    tx: Prisma.TransactionClient,
    actor: PaperActor,
    entry: Omit<PaperAuditEntry, 'userId'>,
  ) {
    return this.paperRepository.createAuditLog(
      { ...entry, userId: actor.id },
      tx,
    );
  }

  // PA-4.4: while a paper is still DRAFT, a group that became active after
  // generation gets its sheet when generate is pressed again. Existing sheets
  // are never changed or removed, and a paper past DRAFT is returned as is.
  // The addition is audited (PA-4.4 / PA-20.1) as GENERATED with
  // `existingPaper: true`; a call that adds nothing writes nothing.
  private async addMissingSheetsWhileDraft(
    paper: PaperWithSheets,
    tx: Prisma.TransactionClient,
    actor: PaperActor,
  ): Promise<PaperWithSheets> {
    if (!this.workflowState.allowsDraftStructuralEdits(paper.status)) {
      return paper;
    }

    const groups = await this.paperRepository.getActiveGroups(tx);
    const haveSheet = new Set(paper.order_sheet.map((s) => s.group_id));
    const missing = groups.filter((g) => !haveSheet.has(g.id));

    if (missing.length === 0) {
      return paper;
    }

    await this.paperRepository.generateOrderSheets(paper.id, missing, tx);

    await this.audit(tx, actor, {
      paperId: paper.id,
      action: PaperAuditAction.GENERATED,
      fromStatus: paper.status,
      toStatus: paper.status,
      details: {
        saleDate: formatIsoDate(paper.sale_date),
        existingPaper: true,
        sheetsAdded: missing.length,
        groupIds: missing.map((g) => g.id),
      },
    });

    return (await this.paperRepository.findPaperById(paper.id, tx)) ?? paper;
  }

  // PA-4.8 / PA-4.9: a paper for a date before the ordering date.
  private assertBackfillAllowed(
    targetSaleDate: Date,
    latestSaleDate: Date,
    reason: string | undefined,
    actor: PaperActor,
  ): void {
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenException(ERROR_MESSAGES.BACKFILL_ADMIN_ONLY);
    }

    if (!reason) {
      throw new BadRequestException(ERROR_MESSAGES.BACKFILL_REASON_REQUIRED);
    }

    const daysBack = Math.round(
      (latestSaleDate.getTime() - targetSaleDate.getTime()) / DAY_MS,
    );

    if (daysBack > DATE_CONFIG.MAX_BACKDATE_DAYS) {
      throw new BadRequestException(
        ERROR_MESSAGES.BACKFILL_TOO_OLD(DATE_CONFIG.MAX_BACKDATE_DAYS),
      );
    }
  }

  async generatePaperService(dto: GeneratePaperDto, actor: PaperActor) {
    // latestSaleDate = tomorrow (IST): the ordering paper. Without `date` that
    // is what is generated. An earlier date is a backfill (PA-4.8); a later
    // one is rejected.
    const { saleDate: latestSaleDate } = resolveGenerationDates(
      new Date(),
      DATE_CONFIG.TIMEZONE,
      DATE_CONFIG.GENERATION_SALE_DATE_OFFSET_DAYS,
    );

    let targetSaleDate = latestSaleDate;

    if (dto.date !== undefined) {
      const requested = parseStrictDate(dto.date);

      if (!requested) {
        throw new BadRequestException(ERROR_MESSAGES.INVALID_DATE_FORMAT);
      }

      if (requested.getTime() > latestSaleDate.getTime()) {
        throw new BadRequestException(
          ERROR_MESSAGES.FUTURE_DATE_NOT_ALLOWED(formatIsoDate(latestSaleDate)),
        );
      }

      targetSaleDate = requested;
    }

    const isBackfill = targetSaleDate.getTime() < latestSaleDate.getTime();
    const orderDate = addDaysUtc(
      targetSaleDate,
      -DATE_CONFIG.GENERATION_SALE_DATE_OFFSET_DAYS,
    );
    const nextSaleDay = addDaysUtc(targetSaleDate, 1);

    const { paper, created } = await this.runPaperTransaction(async (tx) => {
      const existingPaper = await this.paperRepository.findPaperBySaleDate(
        targetSaleDate,
        nextSaleDay,
        tx,
      );

      // Idempotent (PA-4.3): an existing paper is returned to anyone, for any
      // allowed date. Only creating a past paper needs the admin rules.
      if (existingPaper) {
        return {
          paper: await this.addMissingSheetsWhileDraft(
            existingPaper,
            tx,
            actor,
          ),
          created: false,
        };
      }

      if (isBackfill) {
        this.assertBackfillAllowed(
          targetSaleDate,
          latestSaleDate,
          dto.reason,
          actor,
        );
      }

      const created = await this.paperRepository.createPaper(
        orderDate,
        targetSaleDate,
        tx,
      );

      const groups = await this.paperRepository.getActiveGroups(tx);

      if (!groups || groups.length === 0) {
        throw new BadRequestException(ERROR_MESSAGES.NO_ACTIVE_GROUPS);
      }

      await this.paperRepository.generateOrderSheets(created.id, groups, tx);

      await this.dairyTraysRepository.getOrCreateDairyTrayPaper(created.id, tx);

      // Same shape as the "already exists" path (paper + sheets).
      const withSheets = await this.paperRepository.findPaperById(
        created.id,
        tx,
      );

      if (!withSheets) {
        throw new Error(
          `Paper ${created.id} vanished inside its own transaction`,
        );
      }

      await this.audit(tx, actor, {
        paperId: created.id,
        action: isBackfill
          ? PaperAuditAction.GENERATED_BACKFILL
          : PaperAuditAction.GENERATED,
        toStatus: OrderPaperStatus.DRAFT,
        reason: isBackfill ? dto.reason : null,
        details: {
          saleDate: formatIsoDate(targetSaleDate),
          sheets: groups.length,
        },
      });

      return { paper: withSheets, created: true };
    }).catch(async (err: unknown) => {
      // Two concurrent requests for the same date can both pass the
      // existingPaper check and race on the unique (sale_date/order_date)
      // constraint. Generation is idempotent per date, so resolve that case
      // by returning the winner's paper. The re-query by sale date is the
      // guard: a different unique violation finds no paper and is rethrown.
      if (isUniqueViolation(err)) {
        const existingPaper = await this.paperRepository.findPaperBySaleDate(
          targetSaleDate,
          nextSaleDay,
        );
        if (existingPaper) {
          return { paper: existingPaper, created: false };
        }
      }
      throw err;
    });

    return { ...(await this.paperView(paper, actor)), created };
  }

  // PA-5.1: the two papers that are alive today, by name. `delivery` is being
  // completed today (sale date today, generated yesterday). `ordering` is being
  // ordered today (sale date tomorrow). Each is null if it does not exist.
  async getCurrentPapersService(actor: PaperActor) {
    const today = getTodayInZone(new Date(), DATE_CONFIG.TIMEZONE);
    const tomorrow = addDaysUtc(today, 1);
    const dayAfter = addDaysUtc(today, 2);

    const [delivery, ordering] = await Promise.all([
      this.paperRepository.findPaperBySaleDate(today, tomorrow),
      this.paperRepository.findPaperBySaleDate(tomorrow, dayAfter),
    ]);

    const [deliveryView, orderingView] = await Promise.all([
      delivery ? this.paperView(delivery, actor) : null,
      ordering ? this.paperView(ordering, actor) : null,
    ]);

    return {
      dates: {
        delivery: formatIsoDate(today),
        ordering: formatIsoDate(tomorrow),
      },
      delivery: deliveryView,
      ordering: orderingView,
    };
  }

  private async findPaperOrThrow(paperId: number) {
    const paper = await this.paperRepository.findPaperById(paperId);

    if (!paper) {
      throw new NotFoundException(ERROR_MESSAGES.PAPER_NOT_FOUND);
    }

    return paper;
  }

  // PA-5.7: empty string means "not given", like `?date=`. A repeated
  // parameter (an array) is rejected.
  private optionalText(value: unknown, message: string): string | undefined {
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string') throw new BadRequestException(message);
    return value;
  }

  private parseOptionalDay(value: unknown): Date | undefined {
    const text = this.optionalText(value, ERROR_MESSAGES.INVALID_DATE_FORMAT);
    if (text === undefined) return undefined;
    const parsed = parseStrictDate(text);
    if (!parsed) {
      throw new BadRequestException(ERROR_MESSAGES.INVALID_DATE_FORMAT);
    }
    return parsed;
  }

  private parseListFilters(raw: {
    status?: unknown;
    dateFrom?: unknown;
    dateTo?: unknown;
    order?: unknown;
    include?: unknown;
  }): PaperListFilters & { withSummary: boolean } {
    const status = this.optionalText(
      raw.status,
      ERROR_MESSAGES.INVALID_STATUS_FILTER,
    );
    if (
      status !== undefined &&
      !Object.values(OrderPaperStatus).includes(status as OrderPaperStatus)
    ) {
      throw new BadRequestException(ERROR_MESSAGES.INVALID_STATUS_FILTER);
    }

    const from = this.parseOptionalDay(raw.dateFrom);
    const to = this.parseOptionalDay(raw.dateTo);
    if (from && to && from.getTime() > to.getTime()) {
      throw new BadRequestException(ERROR_MESSAGES.DATE_RANGE_INVERTED);
    }

    const order =
      this.optionalText(raw.order, ERROR_MESSAGES.INVALID_SORT_ORDER) ?? 'desc';
    if (order !== 'asc' && order !== 'desc') {
      throw new BadRequestException(ERROR_MESSAGES.INVALID_SORT_ORDER);
    }

    const include = this.optionalText(
      raw.include,
      ERROR_MESSAGES.INVALID_INCLUDE,
    );
    if (include !== undefined && include !== 'summary') {
      throw new BadRequestException(ERROR_MESSAGES.INVALID_INCLUDE);
    }

    return {
      status: status as OrderPaperStatus | undefined,
      from,
      to,
      order,
      withSummary: include === 'summary',
    };
  }

  // PA-5.8: one grouped query per source, not one per paper.
  private async buildListSummaries(paperIds: number[]) {
    if (paperIds.length === 0) return null;

    const [sheets, propagation] = await Promise.all([
      this.paperRepository.countSheetsForPapers(paperIds),
      this.propagationOutboxRepository.summarizeForPapers(paperIds),
    ]);

    return { sheets, propagation };
  }

  async getPaperByIdService(paperId: number, actor: PaperActor) {
    return this.paperView(await this.findPaperOrThrow(paperId), actor);
  }

  // PA-5.2
  async getPaperByDateService(date: string, actor: PaperActor) {
    const start = parseStrictDate(date);
    if (!start) {
      throw new BadRequestException(ERROR_MESSAGES.INVALID_DATE_FORMAT);
    }
    const paper = await this.paperRepository.findPaperBySaleDate(
      start,
      addDaysUtc(start, 1),
    );
    if (!paper) {
      throw new NotFoundException(ERROR_MESSAGES.PAPER_NOT_FOUND);
    }
    return this.paperView(paper, actor);
  }

  async getPapersService(query: PaperListQueryDto) {
    const page = parseQueryInt('page', query.page, PAPER_LIST_MAX_PAGE);
    const pageSize = parseQueryInt('pageSize', query.pageSize, INT32_MAX);

    const { withSummary, ...filters } = this.parseListFilters(query);

    const {
      papers,
      total,
      page: appliedPage,
      pageSize: appliedPageSize,
    } = await this.paperRepository.findAllPapers(
      page,
      pageSize || undefined, // 0 = default (PA-5.4)
      filters,
    );

    const summaries = withSummary
      ? await this.buildListSummaries(papers.map((p) => p.id))
      : null;

    return {
      total,
      page: appliedPage,
      pageSize: appliedPageSize,
      items: papers.map((paper) => ({
        paper,
        workflow: this.workflowBuilder.buildPaperWorkflow(paper.status),
        ...(summaries
          ? {
              summary: {
                sheets: summaries.sheets[paper.id],
                propagation: summaries.propagation[paper.id],
              },
            }
          : {}),
      })),
    };
  }

  // PA-19: read-only. The checks never write, so a repeatable-read snapshot is
  // enough and it never competes with employees' saves the way a serializable
  // transaction can.
  async getReadinessService(paperId: number) {
    return runReadSnapshot(
      this.prisma,
      (tx) => this.paperValidationService.getReadiness(paperId, tx),
      { timeoutMs: PAPER_TRANSACTION_TIMEOUT_MS },
    );
  }

  // PA-5.9: Paper owns no business data, so this only reports what each sheet
  // row already records: whether it is marked no-operation, how many order
  // lines it has and when each owning module last saved it. The timestamps are
  // written by Orders (order_items_updated_at, order_morning_entry_saved_at),
  // Client Trays and Collections; Paper does not interpret them.
  async getProgressService(paperId: number) {
    const paper = await this.findPaperOrThrow(paperId);
    const sheets = await this.paperRepository.getPaperSheets(paperId);

    const rows = sheets.map((s) => ({
      sheetId: s.id,
      groupId: s.group_id,
      groupName: s.master_group.name,
      deliverySession: s.delivery_session,
      groupActive: s.master_group.is_active,
      noOperation: s.no_operation,
      orderLines: s._count.order_sheet_items,
      orderItemsSavedAt: s.order_items_updated_at,
      morningEntrySavedAt: s.order_morning_entry_saved_at,
      clientTraysSavedAt: s.client_trays_updated_at,
      collectionsSavedAt: s.collections_updated_at,
    }));

    return {
      paperId: paper.id,
      status: paper.status,
      totals: {
        sheets: rows.length,
        noOperation: rows.filter((r) => r.noOperation).length,
        withOrderLines: rows.filter((r) => r.orderLines > 0).length,
        orderItemsSaved: rows.filter((r) => r.orderItemsSavedAt).length,
        morningEntrySaved: rows.filter((r) => r.morningEntrySavedAt).length,
        clientTraysSaved: rows.filter((r) => r.clientTraysSavedAt).length,
        collectionsSaved: rows.filter((r) => r.collectionsSavedAt).length,
      },
      sheets: rows,
    };
  }

  async submitNightEntryService(paperId: number, actor: PaperActor) {
    await this.runPaperTransaction(
      async (tx) => {
        const current =
          await this.paperValidationService.validateNightSubmitReadiness(
            paperId,
            tx,
          );

        this.workflowState.validateTransition(
          current.status,
          OrderPaperStatus.NIGHT_SUBMITTED,
        );

        await this.paperRepository.submitNightEntry(paperId, tx);

        await this.audit(tx, actor, {
          paperId,
          action: PaperAuditAction.NIGHT_SUBMITTED,
          fromStatus: current.status,
          toStatus: OrderPaperStatus.NIGHT_SUBMITTED,
        });
      },
      { timeoutMs: PAPER_TRANSACTION_TIMEOUT_MS },
    );

    return this.getPaperByIdService(paperId, actor);
  }

  async submitMorningEntryService(paperId: number, actor: PaperActor) {
    await this.runPaperTransaction(
      async (tx) => {
        const current =
          await this.paperValidationService.validateMorningSubmitReadiness(
            paperId,
            tx,
          );

        this.workflowState.validateTransition(
          current.status,
          OrderPaperStatus.MORNING_SUBMITTED,
        );

        await this.paperRepository.submitMorningEntry(paperId, tx);

        await this.audit(tx, actor, {
          paperId,
          action: PaperAuditAction.MORNING_SUBMITTED,
          fromStatus: current.status,
          toStatus: OrderPaperStatus.MORNING_SUBMITTED,
        });
      },
      { timeoutMs: PAPER_TRANSACTION_TIMEOUT_MS },
    );

    return this.getPaperByIdService(paperId, actor);
  }

  async finalizePaperService(
    paperId: number,
    actor: PaperActor,
    expectedStatus?: OrderPaperStatus,
  ) {
    const warnings = await this.runPaperTransaction(
      async (tx) => {
        const { paper: current, warnings } =
          await this.paperValidationService.validateFinalizeReadiness(
            paperId,
            tx,
            expectedStatus,
          );

        this.workflowState.validateTransition(
          current.status,
          OrderPaperStatus.FINALIZED,
        );

        // Financial finalization is synchronous. Downstream tray
        // propagation is recorded in the outbox in this same transaction
        // and completes asynchronously; its progress is returned with the
        // response and tracked separately (see getPropagationStatusService).
        await this.dependencyOrchestrator.execute(
          DEPENDENCY_MODULES.PAPER,
          DEPENDENCY_TRIGGERS.ON_FINALIZE,
          {
            paperId,
            tx,
          },
        );

        await this.paperRepository.finalizePaper(paperId, tx);

        // PA-8.9: warnings the admin finalized through are part of the record.
        await this.audit(tx, actor, {
          paperId,
          action: PaperAuditAction.FINALIZED,
          fromStatus: current.status,
          toStatus: OrderPaperStatus.FINALIZED,
          details: warnings.length > 0 ? { warnings } : undefined,
        });

        return warnings;
      },
      { timeoutMs: PAPER_TRANSACTION_TIMEOUT_MS },
    );

    return { ...(await this.getPaperByIdService(paperId, actor)), warnings };
  }

  async reopenPaperService(
    paperId: number,
    reason: string,
    actor: PaperActor,
    expectedStatus?: OrderPaperStatus,
  ) {
    await this.runPaperTransaction(async (tx) => {
      const current = await this.paperRepository.findPaperById(paperId, tx);

      if (!current) {
        throw new NotFoundException(ERROR_MESSAGES.PAPER_NOT_FOUND);
      }

      this.assertExpectedStatus(current.status, expectedStatus);

      if (current.status === OrderPaperStatus.REOPENED) {
        throw new ConflictException(ERROR_MESSAGES.ALREADY_REOPENED);
      }

      this.workflowState.validateTransition(
        current.status,
        OrderPaperStatus.REOPENED,
      );

      await this.paperRepository.reopenPaper(paperId, reason, tx);

      await this.audit(tx, actor, {
        paperId,
        action: PaperAuditAction.REOPENED,
        fromStatus: current.status,
        toStatus: OrderPaperStatus.REOPENED,
        reason,
      });
    });

    return this.getPaperByIdService(paperId, actor);
  }

  // PA-18: ADMIN steps a MORNING_SUBMITTED paper back to NIGHT_SUBMITTED.
  async revertMorningSubmitService(
    paperId: number,
    reason: string,
    actor: PaperActor,
  ) {
    await this.runPaperTransaction(async (tx) => {
      const current = await this.paperRepository.findPaperById(paperId, tx);

      if (!current) {
        throw new NotFoundException(ERROR_MESSAGES.PAPER_NOT_FOUND);
      }

      if (!this.workflowState.canRevertMorning(current.status)) {
        throw new BadRequestException(
          ERROR_MESSAGES.REVERT_ONLY_MORNING_SUBMITTED(current.status),
        );
      }

      this.workflowState.validateTransition(
        current.status,
        OrderPaperStatus.NIGHT_SUBMITTED,
      );

      await this.paperRepository.revertMorningSubmit(paperId, tx);

      await this.audit(tx, actor, {
        paperId,
        action: PaperAuditAction.MORNING_REVERTED,
        fromStatus: current.status,
        toStatus: OrderPaperStatus.NIGHT_SUBMITTED,
        reason,
      });
    });

    return this.getPaperByIdService(paperId, actor);
  }

  // PA-17: mark (or unmark) routes that have no business on this paper.
  async setSheetsNoOperationService(
    paperId: number,
    dto: SetSheetsNoOperationDto,
    actor: PaperActor,
  ) {
    await this.runPaperTransaction(async (tx) => {
      const paper = await this.paperRepository.findPaperById(paperId, tx);

      if (!paper) {
        throw new NotFoundException(ERROR_MESSAGES.PAPER_NOT_FOUND);
      }

      if (!this.workflowState.canMarkNoOperation(paper.status)) {
        throw new BadRequestException(
          ERROR_MESSAGES.NO_OPERATION_ONLY_DRAFT(paper.status),
        );
      }

      const found = await this.paperRepository.findSheetIdsInPaper(
        paperId,
        dto.sheetIds,
        tx,
      );
      const foundIds = new Set(found.map((s) => s.id));
      const missing = dto.sheetIds.filter((id) => !foundIds.has(id));

      if (missing.length > 0) {
        throw new BadRequestException(
          ERROR_MESSAGES.SHEETS_NOT_IN_PAPER(missing, paperId),
        );
      }

      const requested = new Set(dto.sheetIds);
      const toChange = paper.order_sheet.filter(
        (s) => requested.has(s.id) && s.no_operation !== dto.noOperation,
      );

      // B10: a sheet with saved orders or collections cannot be marked.
      if (dto.noOperation) {
        const withData = new Set(
          await this.paperRepository.findSheetIdsWithData(
            toChange.map((s) => s.id),
            tx,
          ),
        );
        if (withData.size > 0) {
          const routes = toChange
            .filter((s) => withData.has(s.id))
            .map((s) => s.master_group.name);
          throw new ConflictException(
            `These routes still have orders or collections data: ${routes.join(', ')}. Clear the data first, then mark them no-operation.`,
          );
        }
      }

      const changed = await this.paperRepository.setSheetsNoOperation(
        paperId,
        dto.sheetIds,
        dto.noOperation,
        tx,
      );

      // Setting a value that is already set changes and records nothing.
      if (changed > 0) {
        await this.audit(tx, actor, {
          paperId,
          action: PaperAuditAction.SHEET_OPERATION_CHANGED,
          fromStatus: paper.status,
          toStatus: paper.status,
          details: {
            sheetIds: toChange.map((s) => s.id),
            routes: toChange.map((s) => s.master_group.name),
          },
        });
      }
    });

    return this.getPaperByIdService(paperId, actor);
  }

  async getPropagationStatusService(paperId: number, actor: PaperActor) {
    await this.findPaperOrThrow(paperId);
    return this.maskPropagation(
      await this.propagationOutboxRepository.summarizeForPaper(paperId),
      actor,
    );
  }

  async retryFailedPropagationService(paperId: number, actor: PaperActor) {
    await this.findPaperOrThrow(paperId);

    const requeued = await runSerializableTransaction(
      this.prisma,
      async (tx) => {
        const count =
          await this.propagationOutboxRepository.requeueFailedForPaper(
            paperId,
            tx,
          );

        if (count > 0) {
          await this.audit(tx, actor, {
            paperId,
            action: PaperAuditAction.PROPAGATION_RETRIED,
            details: { requeued: count },
          });
        }

        return count;
      },
    );

    return {
      requeued,
      propagation:
        await this.propagationOutboxRepository.summarizeForPaper(paperId),
    };
  }

  // PA-10.6: an admin gives up on FAILED propagation rows. They are kept
  // (status DISMISSED) with their error, and stop blocking the next finalize.
  async dismissFailedPropagationService(
    paperId: number,
    reason: string,
    actor: PaperActor,
  ) {
    await this.findPaperOrThrow(paperId);

    const dismissed = await runSerializableTransaction(
      this.prisma,
      async (tx) => {
        const rows =
          await this.propagationOutboxRepository.dismissFailedForPaper(
            paperId,
            tx,
          );

        if (rows.length > 0) {
          await this.audit(tx, actor, {
            paperId,
            action: PaperAuditAction.PROPAGATION_DISMISSED,
            reason,
            details: {
              dismissed: rows.map((r) => ({
                id: r.id,
                type: r.type,
                lastError: r.last_error,
              })),
            },
          });
        }

        return rows.length;
      },
    );

    return {
      dismissed,
      propagation:
        await this.propagationOutboxRepository.summarizeForPaper(paperId),
    };
  }

  // PA-10.3 / PA-10.12
  async listPropagationProblemsService(
    query: PropagationProblemsQueryDto,
    maxLimit: number = PAPER_PROBLEMS_LIST_LIMIT,
  ) {
    const limit = this.applyLimit(
      parseQueryInt('limit', query.limit, INT32_MAX),
      maxLimit,
    );
    const afterId = parseQueryInt('afterId', query.afterId, INT32_MAX);
    if (afterId !== undefined && afterId < 1) {
      throw new BadRequestException(
        ERROR_MESSAGES.INVALID_AUDIT_FILTER_ID('afterId'),
      );
    }

    const rows = await this.propagationOutboxRepository.listProblems(
      PROPAGATION_OUTBOX_PROBLEM_AFTER_MS,
      { limit, afterId },
    );

    // The outbox has no relation to the paper; `paper` is null if it was deleted.
    const papers =
      rows.length === 0
        ? []
        : await this.paperRepository.findPapersByIds([
            ...new Set(rows.map((r) => r.paper_id)),
          ]);
    const byId = new Map(papers.map((p) => [p.id, p]));

    return rows.map((row) => ({
      ...row,
      paper: byId.get(row.paper_id) ?? null,
    }));
  }

  private async findPropagationRowOrThrow(outboxId: number) {
    const row = await this.propagationOutboxRepository.findRow(outboxId);
    if (!row) {
      throw new NotFoundException(ERROR_MESSAGES.PROPAGATION_ROW_NOT_FOUND);
    }
    return row;
  }

  // An orphan row (paper deleted) can still be acted on; there is just no
  // paper to attach the audit entry to.
  private async auditPropagationRow(
    tx: Prisma.TransactionClient,
    actor: PaperActor,
    row: {
      id: number;
      type: string;
      paper_id: number;
      last_error: string | null;
    },
    entry: { action: PaperAuditAction; reason?: string },
  ) {
    const [paper] = await this.paperRepository.findPapersByIds(
      [row.paper_id],
      tx,
    );
    if (!paper) return;
    await this.audit(tx, actor, {
      paperId: paper.id,
      action: entry.action,
      reason: entry.reason,
      details: {
        scope: 'ROW',
        outboxId: row.id,
        type: row.type,
        lastError: row.last_error,
      },
    });
  }

  // PA-10.11
  async retryPropagationRowService(outboxId: number, actor: PaperActor) {
    const row = await this.findPropagationRowOrThrow(outboxId);

    await runSerializableTransaction(this.prisma, async (tx) => {
      const count = await this.propagationOutboxRepository.requeueProblemRow(
        outboxId,
        PROPAGATION_OUTBOX_PROBLEM_AFTER_MS,
        tx,
      );
      if (count !== 1) {
        throw new ConflictException(ERROR_MESSAGES.PROPAGATION_ROW_NOT_PROBLEM);
      }
      await this.auditPropagationRow(tx, actor, row, {
        action: PaperAuditAction.PROPAGATION_RETRIED,
      });
    });

    return {
      requeued: 1,
      propagation: await this.propagationOutboxRepository.summarizeForPaper(
        row.paper_id,
      ),
    };
  }

  // PA-10.11
  async dismissPropagationRowService(
    outboxId: number,
    reason: string,
    actor: PaperActor,
  ) {
    const row = await this.findPropagationRowOrThrow(outboxId);

    await runSerializableTransaction(this.prisma, async (tx) => {
      const count = await this.propagationOutboxRepository.dismissProblemRow(
        outboxId,
        PROPAGATION_OUTBOX_PROBLEM_AFTER_MS,
        tx,
      );
      if (count !== 1) {
        throw new ConflictException(ERROR_MESSAGES.PROPAGATION_ROW_NOT_PROBLEM);
      }
      await this.auditPropagationRow(tx, actor, row, {
        action: PaperAuditAction.PROPAGATION_DISMISSED,
        reason,
      });
    });

    return {
      dismissed: 1,
      propagation: await this.propagationOutboxRepository.summarizeForPaper(
        row.paper_id,
      ),
    };
  }

  // PA-10.13
  async exportPropagationProblemsCsvService(
    query: PropagationProblemsQueryDto,
  ) {
    const rows = await this.listPropagationProblemsService(
      query,
      PAPER_EXPORT_HARD_LIMIT + 1,
    );
    if (rows.length > PAPER_EXPORT_HARD_LIMIT) {
      throw new PayloadTooLargeException(
        `This export has more than ${PAPER_EXPORT_HARD_LIMIT} rows. Narrow the filters and try again.`,
      );
    }
    return toCsv(
      [
        'id',
        'paper_id',
        'sale_date',
        'paper_status',
        'type',
        'status',
        'attempts',
        'last_error',
        'updated_at',
      ],
      rows.map((r) => [
        r.id,
        r.paper_id,
        r.paper ? formatIsoDate(r.paper.sale_date) : '',
        r.paper?.status,
        r.type,
        r.status,
        r.attempts,
        r.last_error,
        r.updated_at,
      ]),
    );
  }

  // PA-20 / PA-20.8: one paper's log, or (paperId null) the cross-paper log.
  async getAuditLogService(
    paperId: number | null,
    query: GlobalAuditQueryDto = {},
  ) {
    if (paperId !== null) await this.findPaperOrThrow(paperId);
    return this.paperRepository.listAuditLog(
      paperId,
      this.parseAuditFilters(query, paperId === null),
    );
  }

  private parseAuditFilters(
    query: GlobalAuditQueryDto,
    crossPaper: boolean,
  ): PaperAuditFilters {
    const action = this.optionalText(
      query.action,
      ERROR_MESSAGES.INVALID_AUDIT_ACTION,
    );
    if (
      action !== undefined &&
      !Object.values(PaperAuditAction).includes(action as PaperAuditAction)
    ) {
      throw new BadRequestException(ERROR_MESSAGES.INVALID_AUDIT_ACTION);
    }

    const ids = {
      userId: parseQueryInt('userId', query.userId, INT32_MAX),
      beforeId: parseQueryInt('beforeId', query.beforeId, INT32_MAX),
      paperId: crossPaper
        ? parseQueryInt('paperId', query.paperId, INT32_MAX)
        : undefined,
    };
    for (const [name, value] of Object.entries(ids)) {
      if (value !== undefined && value < 1) {
        throw new BadRequestException(
          ERROR_MESSAGES.INVALID_AUDIT_FILTER_ID(name),
        );
      }
    }

    const from = this.parseOptionalDay(query.dateFrom);
    const to = this.parseOptionalDay(query.dateTo);
    if (from && to && from.getTime() > to.getTime()) {
      throw new BadRequestException(ERROR_MESSAGES.DATE_RANGE_INVERTED);
    }

    return {
      action: action as PaperAuditAction | undefined,
      ...ids,
      limit: parseQueryInt('limit', query.limit, INT32_MAX) || undefined,
      // IST calendar days: [start of dateFrom, end of dateTo)
      from: from ? istDayBoundsUtc(from).start : undefined,
      to: to ? istDayBoundsUtc(to).end : undefined,
    };
  }

  // PA-20.9
  async exportAuditCsvService(
    paperId: number | null,
    query: GlobalAuditQueryDto,
  ) {
    if (paperId !== null) await this.findPaperOrThrow(paperId);
    const filters = this.parseAuditFilters(query, paperId === null);
    const rows = await this.paperRepository.listAuditLog(
      paperId,
      { ...filters, limit: PAPER_EXPORT_HARD_LIMIT + 1 },
      undefined,
      PAPER_EXPORT_HARD_LIMIT + 1,
    );
    if (rows.length > PAPER_EXPORT_HARD_LIMIT) {
      throw new PayloadTooLargeException(
        `This export has more than ${PAPER_EXPORT_HARD_LIMIT} rows. Narrow the filters and try again.`,
      );
    }
    return toCsv(
      [
        'id',
        'paper_id',
        'sale_date',
        'action',
        'from_status',
        'to_status',
        'user',
        'reason',
        'details',
        'created_at',
      ],
      rows.map((r) => [
        r.id,
        r.order_paper_id,
        r.order_paper ? formatIsoDate(r.order_paper.sale_date) : '',
        r.action,
        r.from_status,
        r.to_status,
        r.user?.username,
        r.reason,
        r.details,
        r.created_at,
      ]),
    );
  }

  // PA-5.11: papers not finalized whose sale date is more than `days` days
  // before today (IST), oldest first.
  async getStuckPapersService(query: PaperStuckQueryDto) {
    const days = parseQueryInt('days', query.days, PAPER_STUCK_MAX_DAYS) ?? 0;
    if (days < 0) throw new BadRequestException(ERROR_MESSAGES.INVALID_DAYS);

    const today = getTodayInZone(new Date(), DATE_CONFIG.TIMEZONE);
    const papers = await this.paperRepository.listStuckPapers(
      addDaysUtc(today, -days),
      PAPER_STUCK_LIST_LIMIT,
    );

    return Promise.all(
      papers.map(async (paper) => ({
        paper,
        workflow: this.workflowBuilder.buildPaperWorkflow(paper.status),
        daysOverdue: Math.round(
          (today.getTime() - paper.sale_date.getTime()) / DAY_MS,
        ),
        blockedBy: await this.blockedByFor(paper),
      })),
    );
  }

  // PA-4.11: the explicit form of the "add sheets for new groups" side effect
  // of generate (PA-4.4).
  async syncSheetsService(paperId: number, actor: PaperActor) {
    const sheetsAdded = await this.runPaperTransaction(async (tx) => {
      const paper = await this.paperRepository.findPaperById(paperId, tx);
      if (!paper) throw new NotFoundException(ERROR_MESSAGES.PAPER_NOT_FOUND);
      if (!this.workflowState.allowsDraftStructuralEdits(paper.status)) {
        throw new BadRequestException(
          ERROR_MESSAGES.SYNC_ONLY_DRAFT(paper.status),
        );
      }
      const after = await this.addMissingSheetsWhileDraft(paper, tx, actor);
      return after.order_sheet.length - paper.order_sheet.length;
    });

    return { ...(await this.getPaperByIdService(paperId, actor)), sheetsAdded };
  }

  // PA-21: removes a paper that should never have existed. Only an empty
  // DRAFT shell qualifies. The audit rows cascade away with the paper, so the
  // record is kept in paper_void_log.
  async voidPaperService(paperId: number, reason: string, actor: PaperActor) {
    return this.runPaperTransaction(async (tx) => {
      const paper = await this.paperRepository.findPaperById(paperId, tx);
      if (!paper) throw new NotFoundException(ERROR_MESSAGES.PAPER_NOT_FOUND);
      if (!this.workflowState.allowsDraftStructuralEdits(paper.status)) {
        throw new BadRequestException(
          ERROR_MESSAGES.VOID_ONLY_DRAFT(paper.status),
        );
      }

      const a = await this.paperRepository.countPaperActivity(paperId, tx);
      if (a.orderLines + a.collections + a.allocations > 0) {
        throw new ConflictException(
          ERROR_MESSAGES.VOID_HAS_DATA(
            a.orderLines,
            a.collections,
            a.allocations,
          ),
        );
      }

      await this.paperRepository.createVoidLog(
        {
          paperId,
          orderDate: paper.order_date,
          saleDate: paper.sale_date,
          status: paper.status,
          reason,
          userId: actor.id,
          details: { sheets: paper.order_sheet.length },
        },
        tx,
      );
      await this.paperRepository.deletePropagationRows(paperId, tx);
      await this.paperRepository.deletePaper(paperId, tx);

      return {
        voided: true,
        paperId,
        saleDate: formatIsoDate(paper.sale_date),
      };
    });
  }

  async listVoidedPapersService() {
    return this.paperRepository.listVoidLog();
  }
}
