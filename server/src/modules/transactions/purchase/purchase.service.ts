import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { PurchaseRepository } from './purchase.repository.js';
import { PurchaseBuilder } from './purchase.builder.js';
import { SavePurchaseDto } from './dto/purchase.dto.js';
import {
  ExplicitPurchaseEntry,
  PurchaseValidationService,
} from './services/purchase-validation.service.js';
import { AllocationSummaryBuilder } from '../../../common/builders/allocation-summary.builder.js';
import { WorkflowStateService } from '../workflow/workflow-state.service.js';
import { OrderItemsRepository } from '../../../common/repositories/order-items.repository.js';
import {
  PURCHASE_ERROR_MESSAGES as MSG,
  STALE_DATA_MESSAGE,
} from './purchase.constants.js';
import { WorkflowBuilder } from '../workflow/workflow.builder.js';
import { PurchaseCommercialService } from './services/purchase-commercial.service.js';
import { PurchaseBillingService } from './services/purchase-billing.service.js';
import { PurchaseVarianceCalculator } from '../../../common/calculators/purchase-variance.calculator.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { DependencyOrchestratorService } from '../dependencies/dependency-orchestrator.service.js';
import {
  DEPENDENCY_MODULES,
  DEPENDENCY_TRIGGERS,
} from '../dependencies/dependency.constant.js';
import { DeliverySession, Prisma } from '../../../generated/prisma/client.js';
import { PurchaseRateDefault } from '../../../types/purchase.types.js';
import { DairyTraysRepository } from '../dairy-trays/dairy-trays.repository.js';
import { TrayCalculationService } from '../../../common/calculators/tray-calculation.service.js';
import { runTransactionSave } from '../../../common/transactions/transaction-save-pipeline.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';
import { buildPurchaseKey } from '../../../common/utils/allocation-key.util.js';
import { assertPurchaseToken, rateKey } from './purchase.util.js';
import { describeProduct } from '../vehicle-allocation/vehicle-allocation.util.js';
import { recordChange } from '../../../common/audit/change-audit.js';
import { AUDIT_ACTIONS } from '../../../common/audit/audit-actions.constants.js';

export type PurchaseActor = { id: number; role: string };

type LogEntry = { level: 'log' | 'warn'; payload: Record<string, unknown> };

@Injectable()
export class PurchaseService {
  private readonly logger = new Logger(PurchaseService.name);

  constructor(
    private readonly purchaseRepository: PurchaseRepository,
    private readonly purchaseBuilder: PurchaseBuilder,
    private readonly allocationSummaryBuilder: AllocationSummaryBuilder,
    private readonly orderItemsRepository: OrderItemsRepository,
    private readonly purchaseValidationService: PurchaseValidationService,
    private readonly purchaseBillingService: PurchaseBillingService,
    private readonly purchaseCommercialService: PurchaseCommercialService,
    private readonly purchaseVarianceCalculator: PurchaseVarianceCalculator,
    private readonly workflowState: WorkflowStateService,
    private readonly workflowBuilder: WorkflowBuilder,
    private readonly prisma: PrismaService,
    private readonly dependencyOrchestrator: DependencyOrchestratorService,
    private readonly trayCalculationService: TrayCalculationService,
    private readonly dairyTraysRepository: DairyTraysRepository,
  ) {}

  // ---------------------------------------------------------------------
  // Read
  // ---------------------------------------------------------------------

  async getPurchases(paperId: number) {
    return runReadSnapshot(this.prisma, async (tx) => {
      const paper = await this.purchaseRepository.findOrderPaperById(
        paperId,
        tx,
      );
      if (!paper) {
        throw new NotFoundException(MSG.ORDER_PAPER_NOT_FOUND);
      }

      const workflow = this.workflowBuilder.buildPurchasesWorkflow(
        paper.status,
      );

      const orderItems =
        await this.orderItemsRepository.getOrderItemsWithSupplyContextByPaperId(
          paperId,
          tx,
        );
      const summaries = this.allocationSummaryBuilder.build(orderItems);
      const allocations =
        await this.purchaseRepository.findVehicleAllocationsByPaperId(
          paperId,
          tx,
        );

      const purchasePaper = await this.purchaseRepository.findPurchasePaper(
        paperId,
        tx,
      );
      const purchaseEntries = purchasePaper
        ? await this.purchaseRepository.findPurchaseEntries(
            purchasePaper.id,
            tx,
          )
        : [];

      const grids = this.purchaseBuilder.applyVehicleAllocations(
        this.purchaseBuilder.buildPurchaseGrids(summaries, allocations),
        allocations,
      );

      // Live default rates only for cells that are not saved (saved cells are FROZEN).
      const savedKeys = new Set(
        purchaseEntries.map((e) => buildPurchaseKey(e)),
      );
      const allocKey = (a: (typeof allocations)[number]) =>
        buildPurchaseKey({
          vehicleId: a.vehicle_id,
          distributorId: a.distributor_id,
          category: a.category,
          productId: a.product_id,
          deliverySession: a.vehicle_allocation_paper.delivery_session,
        });
      const unsaved = allocations.filter((a) => !savedKeys.has(allocKey(a)));

      const linkMap: Awaited<
        ReturnType<PurchaseRepository['getProductLinksBatch']>
      > =
        unsaved.length > 0
          ? await this.purchaseRepository.getProductLinksBatch(
              unsaved.map((a) => ({
                distributorId: a.distributor_id,
                productId: a.product_id,
              })),
              tx,
              true,
            )
          : new Map<
              string,
              Awaited<
                ReturnType<PurchaseRepository['getProductLinksBatch']>
              > extends Map<string, infer T>
                ? T
                : never
            >();

      const requests = unsaved.flatMap((a) => {
        const link = linkMap.get(`${a.distributor_id}_${a.product_id}`);
        return link
          ? [
              {
                productLinkId: link.id,
                effectiveDate:
                  this.purchaseCommercialService.resolveGatepassDateFor(
                    paper.sale_date,
                    a.master_product.master_brand.gatepass_date_policy,
                  ),
              },
            ]
          : [];
      });
      const rateMap =
        await this.purchaseRepository.findProductLinkRatesForDateBatch(
          requests,
          tx,
        );

      // PD-48: a problem with one cell never fails the whole screen.
      const rateDefaults: PurchaseRateDefault[] = unsaved.map((a) => {
        const base = {
          distributorId: a.distributor_id,
          category: a.category,
          vehicleId: a.vehicle_id,
          productId: a.product_id,
          deliverySession: a.vehicle_allocation_paper.delivery_session,
        };
        const missing = (
          issue: PurchaseRateDefault['rateIssue'],
        ): PurchaseRateDefault => ({
          ...base,
          purchaseRate: null,
          pricingQuantity: null,
          rateStatus: 'MISSING_CONFIGURATION',
          rateIssue: issue,
        });

        const link = linkMap.get(`${a.distributor_id}_${a.product_id}`);
        if (!link) return missing('NO_ACTIVE_LINK');

        const date = this.purchaseCommercialService.resolveGatepassDateFor(
          paper.sale_date,
          a.master_product.master_brand.gatepass_date_policy,
        );
        const rate = rateMap.get(rateKey(link.id, date));
        if (!rate) return missing('NO_RATE');

        const pricingQuantity =
          a.master_product.product_order_unit?.pricing_quantity;
        if (!pricingQuantity || Number(pricingQuantity) <= 0)
          return missing('NO_ORDER_UNIT');

        return {
          ...base,
          purchaseRate: Number(rate.purchase_rate),
          pricingQuantity: Number(pricingQuantity),
          gstPercentage: Number(a.master_product.gst_percentage ?? 0),
          rateStatus: 'OK',
        };
      });

      const rated = this.purchaseBuilder.applyPurchaseRates(
        grids,
        rateDefaults,
      );
      const withEntries = this.purchaseBuilder.applyPurchaseEntries(
        rated,
        purchaseEntries,
        allocations,
      );

      // PD-7 (amended): an orphan is not drawn, so it carries no variance.
      const orphanIds = new Set(
        withEntries.orphanedEntries.map((o) => o.entryId),
      );
      const { hasCriticalShortfall } =
        this.purchaseBuilder.applyVarianceMetadata(
          withEntries,
          allocations,
          purchaseEntries.filter((e) => !orphanIds.has(e.id)),
        );
      const totals = this.purchaseBuilder.applyPurchaseTotals(withEntries);

      const hasStaleRows = withEntries.purchases.some((p) =>
        p.rows.some((row) =>
          Object.entries(row).some(
            ([f, v]) => f.endsWith('_stale') && v === true,
          ),
        ),
      );

      // PD-47: morning demand exists but no active morning allocation rows.
      const morningDemand = orderItems.some(
        (i) =>
          i.deliverySession === DeliverySession.MORNING && i.orderedQty > 0,
      );
      const hasMorningAllocation = allocations.some(
        (a) =>
          a.vehicle_allocation_paper.delivery_session ===
            DeliverySession.MORNING && Number(a.allocated_qty) > 0,
      );

      const noAllocations = !allocations.some(
        (a) => Number(a.allocated_qty) > 0,
      );

      return {
        workflow,
        // PD-82: amounts include GST (basic rate + the GST % frozen on the entry).
        taxExclusive: false,
        gstApplied: true,
        hasPurchaseEntries: purchaseEntries.length > 0,
        hasStaleRows,
        hasCriticalShortfall,
        morningAllocationPending: morningDemand && !hasMorningAllocation,
        // PD-38 / PD-61 (amended): with no allocation the screen is empty.
        // signOffRequired is true only when a sign-off is needed AND can be
        // recorded now (purchases editable, PD-66).
        zeroAllocation: {
          noAllocations,
          signedOffAt: purchasePaper?.signed_off_at ?? null,
          signOffRequired:
            noAllocations && !purchasePaper?.signed_off_at && workflow.editable,
        },
        orphanedEntries: withEntries.orphanedEntries,
        purchasePaperUpdatedAt: purchasePaper?.updated_at ?? null,
        totals: {
          estimatedTotalAmount: totals.estimatedTotalAmount,
          // every saved entry, including orphans
          persistedTotalAmount: this.purchaseBuilder.sumAmounts(
            purchaseEntries.map((e) => e.purchase_amount),
          ),
        },
        purchases: withEntries.purchases,
      };
    });
  }

  async savePurchases(
    paperId: number,
    dto: SavePurchaseDto,
    actor: PurchaseActor,
  ) {
    const isAdmin = actor.role === 'ADMIN';

    if (dto.purgeAll) {
      if (!isAdmin) throw new ForbiddenException(MSG.PURGE_FORBIDDEN);
      if (dto.purgeScope !== 'PAPER')
        throw new BadRequestException(MSG.PURGE_SCOPE_REQUIRED);
      if (
        dto.entries.length > 0 ||
        (dto.deletedEntryIds?.length ?? 0) > 0 ||
        dto.reevaluateTrays
      )
        throw new BadRequestException(MSG.PURGE_CONFLICT);
    }
    if (dto.reevaluateTrays && !isAdmin) {
      throw new ForbiddenException(MSG.REEVALUATE_FORBIDDEN);
    }

    // PD-39 / B8: omitted = no entry. A blank (null) on an already-saved entry
    // becomes 0; a blank on a never-saved entry is left out of the payload.
    const submitted = dto.entries.filter((e) => e.purchasedQty !== undefined);

    return runTransactionSave(this.prisma, {
      loadContext: async (tx) => {
        const logs: LogEntry[] = []; // written after commit, so a retry never duplicates them (PD-19)

        const paper = await this.purchaseRepository.findOrderPaperById(
          paperId,
          tx,
        );
        if (!paper) throw new NotFoundException(MSG.ORDER_PAPER_NOT_FOUND);

        // PD-52
        if (!this.workflowState.canEditPurchases(paper.status)) {
          throw new BadRequestException(MSG.EDIT_NOT_ALLOWED);
        }

        const existingPaper = await this.purchaseRepository.findPurchasePaper(
          paperId,
          tx,
        );
        const expectedToken = assertPurchaseToken(
          existingPaper,
          dto.expectedUpdatedAt,
        );

        const existingEntries = existingPaper
          ? await this.purchaseRepository.findPurchaseEntries(
              existingPaper.id,
              tx,
            )
          : [];

        const existingKeySet = new Set(
          existingEntries.map((e) => buildPurchaseKey(e)),
        );
        const explicit: ExplicitPurchaseEntry[] = submitted.flatMap((e) => {
          if (e.purchasedQty === null || e.purchasedQty === undefined) {
            return existingKeySet.has(buildPurchaseKey(e))
              ? [{ ...e, purchasedQty: 0 }]
              : [];
          }
          return [e as ExplicitPurchaseEntry];
        });

        const requestedDeletes = dto.purgeAll
          ? existingEntries.map((e) => e.id)
          : [...new Set(dto.deletedEntryIds ?? [])];

        // PD-9: an empty save never deletes anything by itself.
        if (
          !dto.purgeAll &&
          dto.entries.length === 0 &&
          existingEntries.length > 0 &&
          requestedDeletes.length === 0 &&
          !dto.reevaluateTrays
        ) {
          throw new BadRequestException({
            message: MSG.EMPTY_ENTRIES_GUARDED,
            details: [MSG.EMPTY_ENTRIES_GUARDED],
          });
        }

        const existingById = new Map(existingEntries.map((e) => [e.id, e]));
        const unknownIds = requestedDeletes.filter(
          (id) => !existingById.has(id),
        );
        if (unknownIds.length > 0) {
          throw new BadRequestException({
            message: MSG.INVALID_ENTRIES,
            details: [MSG.DELETE_ID_UNKNOWN(unknownIds)],
          });
        }
        const deleteIds = new Set(requestedDeletes);
        const deletedKeys = new Set(
          requestedDeletes.map((id) => buildPurchaseKey(existingById.get(id)!)),
        );

        const allocations =
          await this.purchaseRepository.findVehicleAllocationsByPaperId(
            paperId,
            tx,
          );

        const { accepted, ignored, linkMap } =
          await this.purchaseValidationService.evaluateEntries({
            entries: explicit,
            allocations,
            existingEntries,
            deletedKeys,
            db: tx,
          });

        const trayRules =
          await this.dairyTraysRepository.getProductTrayRules(tx);

        // PD-34: admin re-evaluation of tray types over the whole sheet.
        const trayOverrides = new Map<number, number | null>();
        if (dto.reevaluateTrays) {
          for (const e of existingEntries) {
            if (deleteIds.has(e.id)) continue;
            const next =
              this.trayCalculationService.resolveTrayRule(
                e.master_product,
                trayRules,
              )?.tray_type_id ?? null;
            if (next !== e.tray_type_id) trayOverrides.set(e.id, next);
          }
        }

        // ---- price new rows (live), keep existing rows frozen (PD-20 / PD-21) ----
        const newOnes = accepted.filter((a) => !a.existing);
        const contexts = new Map<
          string,
          { productLinkId: number; effectiveDate: Date }
        >();
        for (const a of newOnes) {
          const link = linkMap.get(
            `${a.entry.distributorId}_${a.entry.productId}`,
          )!;
          contexts.set(a.key, {
            productLinkId: link.id,
            effectiveDate:
              this.purchaseCommercialService.resolveGatepassDateFor(
                paper.sale_date,
                a.allocation.master_product.master_brand.gatepass_date_policy,
              ),
          });
        }
        const rateMap =
          await this.purchaseRepository.findProductLinkRatesForDateBatch(
            [...contexts.values()],
            tx,
          );

        type Insert = Omit<
          Prisma.purchase_entryCreateManyInput,
          'purchase_paper_id'
        >;
        const inserts: Insert[] = [];
        const updates: {
          id: number;
          data: Prisma.purchase_entryUncheckedUpdateInput;
        }[] = [];
        const trayLogs: Record<string, unknown>[] = [];
        const saveAuditChanges: Record<string, unknown>[] = [];
        const pricingProblems: string[] = [];
        const shortfallWarnings: Record<string, unknown>[] = [];

        // PD-41 (amended, Q12): a shortfall is reported only for an entry this
        // request actually stores or changes.
        const noteShortfall = (a: (typeof accepted)[number]) => {
          const variance = this.purchaseVarianceCalculator.calculate(
            Number(a.allocation.allocated_qty),
            a.entry.purchasedQty,
          );
          if (variance.shortfallWarning) {
            shortfallWarnings.push({
              entry: a.label,
              allocatedQty: Number(a.allocation.allocated_qty),
              purchasedQty: a.entry.purchasedQty,
              signedVariancePercentage: variance.signedVariancePercentage,
              severity: variance.severity,
            });
          }
        };

        for (const a of accepted) {
          const { entry, allocation, existing } = a;

          if (existing) {
            const billing = this.purchaseBillingService.calculate(
              entry.purchasedQty,
              Number(existing.purchase_rate),
              Number(existing.purchase_gst_percentage),
              Number(existing.pricing_quantity),
            );
            const amount = billing.purchaseAmount;

            // PD-33 (amended): the tray type stays frozen, an empty one included.
            // Only the admin re-evaluation (PD-34) looks at today's rules.
            const trayTypeId = trayOverrides.has(existing.id)
              ? trayOverrides.get(existing.id)!
              : this.trayCalculationService.resolveFrozenTrayTypeId(existing);

            const changed =
              Number(existing.purchased_qty) !== entry.purchasedQty ||
              Number(existing.purchase_amount) !== amount ||
              existing.source_allocation_id !== allocation.id ||
              Number(existing.source_allocated_qty ?? NaN) !==
                Number(allocation.allocated_qty) ||
              (existing.tray_type_id ?? null) !== trayTypeId;

            if (changed) {
              const data = {
                purchased_qty: entry.purchasedQty,
                purchase_taxable_amount: billing.taxableAmount,
                purchase_gst_amount: billing.gstAmount,
                purchase_amount: amount,
                source_allocation_id: allocation.id,
                source_allocated_qty: allocation.allocated_qty,
                tray_type_id: trayTypeId,
              };
              updates.push({ id: existing.id, data });
              saveAuditChanges.push({
                kind: 'UPDATE',
                entryId: existing.id,
                key: buildPurchaseKey(existing),
                before: {
                  purchasedQty: Number(existing.purchased_qty),
                  purchaseAmount: Number(existing.purchase_amount),
                  sourceAllocationId: existing.source_allocation_id,
                  sourceAllocatedQty:
                    existing.source_allocated_qty === null
                      ? null
                      : Number(existing.source_allocated_qty),
                  trayTypeId: existing.tray_type_id,
                },
                after: {
                  purchasedQty: entry.purchasedQty,
                  purchaseAmount: amount,
                  sourceAllocationId: allocation.id,
                  sourceAllocatedQty: Number(allocation.allocated_qty),
                  trayTypeId,
                },
              });
              noteShortfall(a);
            }
            if (trayOverrides.has(existing.id)) {
              trayLogs.push({
                entryId: existing.id,
                oldTrayTypeId: existing.tray_type_id,
                newTrayTypeId: trayTypeId,
              });
            }
            continue;
          }

          const ctx = contexts.get(a.key)!;
          const rate = rateMap.get(
            rateKey(ctx.productLinkId, ctx.effectiveDate),
          );
          const orderUnit = allocation.master_product.product_order_unit;
          const orderUnitOk =
            !!orderUnit &&
            orderUnit.units_per_order_unit > 0 &&
            Number(orderUnit.pricing_quantity) > 0;

          if (!rate || !orderUnitOk) {
            if (entry.purchasedQty === 0) {
              // PD-48: not stored (the rate column is mandatory); the cell shows MISSING_CONFIGURATION.
              ignored.push({
                vehicleId: entry.vehicleId,
                deliverySession: entry.deliverySession,
                distributorId: entry.distributorId,
                category: entry.category,
                productId: entry.productId,
                reason: 'MISSING_CONFIGURATION',
              });
            } else if (!rate) {
              pricingProblems.push(
                MSG.RATE_MISSING(
                  a.label,
                  ctx.effectiveDate.toISOString().slice(0, 10),
                ),
              );
            } else {
              pricingProblems.push(MSG.ORDER_UNIT_MISSING(a.label));
            }
            continue;
          }

          const pricingQuantity = Number(orderUnit.pricing_quantity);
          // PD-83: the product's GST % is frozen on the entry with the rate.
          const gstPercentage = Number(
            allocation.master_product.gst_percentage ?? 0,
          );
          const billing = this.purchaseBillingService.calculate(
            entry.purchasedQty,
            Number(rate.purchase_rate),
            gstPercentage,
            pricingQuantity,
          );
          inserts.push({
            delivery_session: entry.deliverySession,
            distributor_id: entry.distributorId,
            category: entry.category,
            vehicle_id: entry.vehicleId,
            product_id: entry.productId,
            product_link_id: ctx.productLinkId,
            // OD-10.4: frozen at creation, never updated afterwards.
            product_label: describeProduct(allocation.master_product),
            purchased_qty: entry.purchasedQty,
            purchase_rate: Number(rate.purchase_rate),
            purchase_gst_percentage: gstPercentage,
            purchase_taxable_amount: billing.taxableAmount,
            purchase_gst_amount: billing.gstAmount,
            purchase_amount: billing.purchaseAmount,
            gatepass_date: ctx.effectiveDate,
            source_allocation_id: allocation.id,
            source_allocated_qty: allocation.allocated_qty,
            tray_type_id:
              this.trayCalculationService.resolveTrayRule(
                allocation.master_product,
                trayRules,
              )?.tray_type_id ?? null,
            units_per_order_unit: orderUnit.units_per_order_unit,
            pricing_quantity: pricingQuantity,
            pricing_unit: orderUnit.pricing_unit,
          });
          saveAuditChanges.push({
            kind: 'INSERT',
            key: a.key,
            after: {
              vehicleId: entry.vehicleId,
              deliverySession: entry.deliverySession,
              distributorId: entry.distributorId,
              category: entry.category,
              productId: entry.productId,
              purchasedQty: entry.purchasedQty,
              purchaseAmount: billing.purchaseAmount,
            },
          });
          noteShortfall(a);
        }

        if (pricingProblems.length > 0) {
          throw new BadRequestException({
            message: MSG.INVALID_ENTRIES,
            details: pricingProblems,
          });
        }

        // Tray re-evaluation for entries that are not part of this save's payload.
        const handled = new Set(accepted.map((a) => a.existing?.id));
        const trayOnly: { id: number; tray: number | null }[] = [];
        for (const [id, tray] of trayOverrides) {
          if (handled.has(id)) continue;
          trayOnly.push({ id, tray });
          saveAuditChanges.push({
            kind: 'TRAY_UPDATE',
            entryId: id,
            key: buildPurchaseKey(existingById.get(id)!),
            before: { trayTypeId: existingById.get(id)!.tray_type_id },
            after: { trayTypeId: tray },
          });
          trayLogs.push({
            entryId: id,
            oldTrayTypeId: existingById.get(id)!.tray_type_id,
            newTrayTypeId: tray,
          });
        }

        const entriesChanged =
          inserts.length + updates.length + trayOnly.length + deleteIds.size >
          0;

        if (shortfallWarnings.length > 0) {
          logs.push({
            level: 'warn',
            payload: {
              action: 'PURCHASE_CRITICAL_SHORTFALL',
              paperId,
              userId: actor.id,
              reason: dto.shortfallComment ?? null,
              newValues: shortfallWarnings,
            },
          });
        }

        return {
          logs,
          paper,
          existingPaper,
          expectedToken,
          paperId_: 0,
          token: null as Date | null,
          inserts,
          updates,
          trayOnly,
          deleteIds,
          existingById,
          ignored,
          shortfallWarnings,
          saveAuditChanges,
          trayLogs,
          entriesChanged,
        };
      },
      plan: (context, tx) => ({
        changed: context.entriesChanged,
        // PD-86 (C2): every real ordinary insert/update save writes one
        // PURCHASE_SAVED row with before/after values in the same transaction.
        audit: () =>
          context.saveAuditChanges.length > 0
            ? {
                entity: 'purchase_paper',
                entityId: context.paperId_,
                paperId,
                action: AUDIT_ACTIONS.PURCHASE_SAVED,
                userId: actor.id,
                details: { changes: context.saveAuditChanges },
              }
            : null,
        write: async () => {
          const paperId_ = context.paperId_;
          await this.purchaseRepository.deletePurchaseEntriesByIds(
            paperId_,
            [...context.deleteIds],
            tx,
          );
          for (const u of context.updates)
            await this.purchaseRepository.updatePurchaseEntry(u.id, u.data, tx);
          for (const t of context.trayOnly)
            await this.purchaseRepository.updatePurchaseEntry(
              t.id,
              { tray_type_id: t.tray },
              tx,
            );
          await this.purchaseRepository.createPurchaseEntries(
            context.inserts.map((r) => ({
              ...r,
              purchase_paper_id: paperId_,
            })),
            tx,
          );

          // Dairy-tray recalculation rebuilds from current state, so a retry is idempotent (PD-19).
          await this.dependencyOrchestrator.execute(
            DEPENDENCY_MODULES.PURCHASE,
            DEPENDENCY_TRIGGERS.ON_SAVE,
            { paperId, tx },
          );

          // PD-35 (amended): the admin override is also on record in the paper audit log.
          if (dto.reevaluateTrays && context.trayLogs.length > 0) {
            await this.purchaseRepository.createTrayReevaluationAudit(
              {
                paperId,
                userId: actor.id,
                status: context.paper.status,
                reason: dto.reason ?? 'Tray re-evaluation',
                details: {
                  changes: context.trayLogs as Prisma.InputJsonValue[],
                },
              },
              tx,
            );
          }
          if (context.deleteIds.size > 0) {
            const oldValues = [...context.deleteIds].map((id) => {
              const e = context.existingById.get(id)!;
              return {
                entryId: id,
                key: buildPurchaseKey(e),
                purchasedQty: Number(e.purchased_qty),
                purchaseAmount: Number(e.purchase_amount),
              };
            });
            // H-3: durable record, same transaction as the delete.
            await recordChange(tx, {
              entity: 'purchase_entry',
              paperId,
              action: dto.purgeAll
                ? AUDIT_ACTIONS.PURCHASE_PURGE_ALL
                : AUDIT_ACTIONS.PURCHASE_DELETE_ENTRIES,
              userId: actor.id,
              details: { reason: dto.reason ?? null, oldValues },
            });
            context.logs.push({
              level: 'log',
              payload: {
                action: dto.purgeAll
                  ? AUDIT_ACTIONS.PURCHASE_PURGE_ALL
                  : AUDIT_ACTIONS.PURCHASE_DELETE_ENTRIES,
                paperId,
                userId: actor.id,
                reason: dto.reason ?? null,
                oldValues,
              },
            });
          }
          if (context.trayLogs.length > 0) {
            context.logs.push({
              level: 'log',
              payload: {
                action: 'PURCHASE_TRAY_REEVALUATION',
                paperId,
                userId: actor.id,
                reason: dto.reason ?? null,
                newValues: context.trayLogs,
              },
            });
          }
        },
      }),
      currentToken: ({ existingPaper }) => existingPaper?.updated_at ?? null,
      advanceToken: async (context, tx) => {
        // Advance the token (first save creates the header), then write.
        let token: Date;
        if (context.existingPaper) {
          const touch =
            await this.purchaseRepository.touchPurchasePaperIfTokenMatches(
              context.existingPaper.id,
              context.expectedToken!,
              tx,
            );
          if (touch.count !== 1)
            throw new ConflictException(STALE_DATA_MESSAGE);
          context.paperId_ = context.existingPaper.id;
          token = touch.touchedAt;
        } else {
          const created = await this.purchaseRepository.createPurchasePaper(
            paperId,
            undefined,
            tx,
          );
          context.paperId_ = created.id;
          token = created.updated_at;
        }
        context.token = token;
        return token;
      },
      buildResponse: (context, result) => ({
        success: true,
        changed: result.changed,
        token: result.token,
        purchasePaperUpdatedAt: result.token,
        deletedEntryIds: result.changed ? [...context.deleteIds] : [],
        ignoredEntries: context.ignored,
        shortfallWarnings: context.shortfallWarnings,
      }),
      afterCommit: (context) => {
        for (const l of context.logs)
          this.logger[l.level](JSON.stringify(l.payload));
      },
    });
  }
}
