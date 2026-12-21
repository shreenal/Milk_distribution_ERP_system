import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PurchaseRepository } from '../purchase.repository.js';
import { PurchaseBillingService } from './purchase-billing.service.js';
import { PurchaseCommercialService } from './purchase-commercial.service.js';
import { WorkflowStateService } from '../../workflow/workflow-state.service.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';

import { runTransactionSave } from '../../../../common/transactions/transaction-save-pipeline.js';
import { AUDIT_ACTIONS } from '../../../../common/audit/audit-actions.constants.js';
import {
  Decimal,
  toDecimal,
  toMoney,
} from '../../../../common/utils/money.util.js';
import {
  PURCHASE_ERROR_MESSAGES as MSG,
  STALE_DATA_MESSAGE,
} from '../purchase.constants.js';
import {
  assertPurchaseToken,
  entryProductLabel,
  rateKey,
} from '../purchase.util.js';
import { describeVehicle } from '../../vehicle-allocation/vehicle-allocation.util.js';
import { RecalculatePurchaseRatesDto } from '../dto/recalculate-purchase-rates.dto.js';
import { SignOffZeroAllocationDto } from '../dto/sign-off-zero-allocation.dto.js';
import { PurchaseActor } from '../purchase.service.js';
import { DairyTraysRepository } from '../../dairy-trays/dairy-trays.repository.js';

@Injectable()
export class PurchaseAdminService {
  private readonly logger = new Logger(PurchaseAdminService.name);

  constructor(
    private readonly repository: PurchaseRepository,
    private readonly billing: PurchaseBillingService,
    private readonly commercial: PurchaseCommercialService,
    private readonly dairyTraysRepository: DairyTraysRepository,
    private readonly workflowState: WorkflowStateService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * PD-23 to PD-25: ADMIN-only, REOPENED papers only, whole paper, all-or-nothing.
   * Refreshes only the purchase rate, gatepass date and amount of every saved
   * entry; the link and the order-unit snapshot stay frozen. Old and new values are logged (no audit table).
   */
  async recalculateRates(
    paperId: number,
    dto: RecalculatePurchaseRatesDto,
    actor: PurchaseActor,
  ) {
    const dryRun = dto.dryRun === true;
    const emptyTotals = { oldAmount: 0, newAmount: 0, difference: 0 };

    return runTransactionSave(this.prisma, {
      loadContext: async (tx) => {
        const paper = await this.repository.findOrderPaperById(paperId, tx);
        if (!paper) throw new NotFoundException(MSG.ORDER_PAPER_NOT_FOUND);
        if (!this.workflowState.allowsAdminRepricing(paper.status)) {
          throw new BadRequestException(MSG.RECALC_ONLY_REOPENED);
        }
        const header = await this.repository.findPurchasePaper(paperId, tx);
        const expected = assertPurchaseToken(header, dto.expectedUpdatedAt);
        if (!header) {
          return {
            entriesChanged: 0,
            changes: [] as Record<string, unknown>[],
            updates: [] as { id: number; data: Record<string, unknown> }[],
            totals: emptyTotals,
            distributors: [] as Record<string, unknown>[],
          };
        }

        const entries = await this.repository.findEntriesForRecalculation(
          header.id,
          tx,
        );
        if (entries.length === 0) {
          return {
            entriesChanged: 0,
            changes: [] as Record<string, unknown>[],
            updates: [] as { id: number; data: Record<string, unknown> }[],
            totals: emptyTotals,
            distributors: [] as Record<string, unknown>[],
          };
        }

        const linkMap = await this.repository.getProductLinksBatch(
          entries.map((e) => ({
            distributorId: e.distributor_id,
            productId: e.product_id,
          })),
          tx,
          true,
        );
        const dateOf = (e: (typeof entries)[number]) =>
          this.commercial.resolveGatepassDateFor(
            paper.sale_date,
            e.master_product.master_brand.gatepass_date_policy,
          );
        const rateMap = await this.repository.findProductLinkRatesForDateBatch(
          entries.flatMap((e) => {
            const link = linkMap.get(`${e.distributor_id}_${e.product_id}`);
            return link
              ? [{ productLinkId: link.id, effectiveDate: dateOf(e) }]
              : [];
          }),
          tx,
        );

        const problems: string[] = [];
        const updates: { id: number; data: Record<string, unknown> }[] = [];
        const changes: Record<string, unknown>[] = [];
        const byDistributor = new Map<
          number,
          {
            name: string;
            count: number;
            oldAmount: Decimal;
            newAmount: Decimal;
          }
        >();

        for (const e of entries) {
          const label = `${describeVehicle(e.master_vehicle)} / ${e.distributor.name} (${e.category}) / ${entryProductLabel(e)} (${e.delivery_session})`;
          const link = linkMap.get(`${e.distributor_id}_${e.product_id}`);
          if (!link) {
            problems.push(
              MSG.LINK_MISSING(e.distributor.name, entryProductLabel(e)),
            );
            continue;
          }
          const date = dateOf(e);
          const rate = rateMap.get(rateKey(link.id, date));
          if (!rate) {
            problems.push(
              MSG.RATE_MISSING(label, date.toISOString().slice(0, 10)),
            );
            continue;
          }
          // PD-23 (amended): the GST % stays frozen on the entry.
          const billing = this.billing.calculate(
            Number(e.purchased_qty),
            Number(rate.purchase_rate),
            Number(e.purchase_gst_percentage),
            Number(e.pricing_quantity),
          );
          const next = {
            gatepass_date: date,
            purchase_rate: Number(rate.purchase_rate),
            purchase_taxable_amount: billing.taxableAmount,
            purchase_gst_amount: billing.gstAmount,
            purchase_amount: billing.purchaseAmount,
          };
          const old = {
            gatepass_date: e.gatepass_date,
            purchase_rate: Number(e.purchase_rate),
            purchase_taxable_amount: Number(e.purchase_taxable_amount),
            purchase_gst_amount: Number(e.purchase_gst_amount),
            purchase_amount: Number(e.purchase_amount),
          };
          if (JSON.stringify(old) !== JSON.stringify(next)) {
            updates.push({ id: e.id, data: next });
            const d = byDistributor.get(e.distributor_id) ?? {
              name: e.distributor.name,
              count: 0,
              oldAmount: new Decimal(0),
              newAmount: new Decimal(0),
            };
            d.count += 1;
            d.oldAmount = d.oldAmount.plus(toDecimal(e.purchase_amount));
            d.newAmount = d.newAmount.plus(toDecimal(next.purchase_amount));
            byDistributor.set(e.distributor_id, d);
            changes.push({
              entryId: e.id,
              entry: label,
              oldValues: old,
              newValues: next,
            });
          }
        }

        // all-or-nothing (PD-24)
        if (problems.length > 0) {
          throw new BadRequestException({
            message: MSG.RECALC_FAILED,
            details: problems,
          });
        }
        const distributors = [...byDistributor.entries()]
          .sort((a, b) => a[1].name.localeCompare(b[1].name))
          .map(([distributorId, d]) => ({
            distributorId,
            distributorName: d.name,
            entriesChanged: d.count,
            oldAmount: toMoney(d.oldAmount),
            newAmount: toMoney(d.newAmount),
            difference: toMoney(d.newAmount.minus(d.oldAmount)),
          }));
        const totals = {
          oldAmount: toMoney(
            distributors.reduce((s, d) => s.plus(d.oldAmount), new Decimal(0)),
          ),
          newAmount: toMoney(
            distributors.reduce((s, d) => s.plus(d.newAmount), new Decimal(0)),
          ),
          difference: toMoney(
            distributors.reduce((s, d) => s.plus(d.difference), new Decimal(0)),
          ),
        };
        return {
          header,
          expected,
          updates,
          changes,
          totals,
          distributors,
          entriesChanged: updates.length,
        };
      },
      plan: (context, tx) => {
        const changed = !dryRun && context.entriesChanged > 0;
        return {
          changed,
          write: async () => {
            if (!changed || !context.header) return;
            for (const u of context.updates) {
              await this.repository.updatePurchaseEntry(u.id, u.data, tx);
            }
            // PD-25 (amended): besides the log, one audit entry on the paper.
            await this.repository.createRateRecalculationAudit(
              {
                paperId,
                userId: actor.id,
                reason: dto.reason,
                details: {
                  entriesChanged: context.updates.length,
                  totals: context.totals,
                  distributors: context.distributors,
                },
              },
              tx,
            );
          },
        };
      },
      currentToken: (context) =>
        'header' in context && context.header
          ? context.header.updated_at
          : null,
      advanceToken: async (context, tx) => {
        if (!('header' in context) || !context.header) {
          throw new ConflictException(STALE_DATA_MESSAGE);
        }
        const touch = await this.repository.touchPurchasePaperIfTokenMatches(
          context.header.id,
          context.expected!,
          tx,
        );
        if (touch.count !== 1) throw new ConflictException(STALE_DATA_MESSAGE);
        return touch.touchedAt;
      },
      buildResponse: (context, result) => ({
        success: true,
        dryRun,
        changed: result.changed,
        token: result.token,
        purchasePaperUpdatedAt: result.token,
        recalculatedEntries: result.changed ? context.entriesChanged : 0,
        entriesChanged: context.entriesChanged,
        totals: context.totals,
        distributors: context.distributors,
      }),
      afterCommit: (context) => {
        // logged after commit so a serialization retry never logs twice.
        // A dry run writes nothing, so it must log nothing.
        if (dryRun) return;
        for (const c of context.changes) {
          this.logger.log(
            JSON.stringify({
              action: 'PURCHASE_RATE_RECALCULATION',
              paperId,
              userId: actor.id,
              reason: dto.reason,
              ...c,
            }),
          );
        }
      },
    });
  }

  /** PD-38: confirms "no purchases" for a paper with no allocation at all. */
  async signOffZeroAllocation(
    paperId: number,
    dto: SignOffZeroAllocationDto,
    actor: PurchaseActor,
  ) {
    return runTransactionSave(this.prisma, {
      loadContext: async (tx) => {
        const paper = await this.repository.findOrderPaperById(paperId, tx);
        if (!paper) throw new NotFoundException(MSG.ORDER_PAPER_NOT_FOUND);
        if (!this.workflowState.canEditPurchases(paper.status)) {
          throw new BadRequestException(MSG.EDIT_NOT_ALLOWED);
        }
        const allocations =
          await this.repository.findVehicleAllocationsByPaperId(paperId, tx);
        if (allocations.some((a) => Number(a.allocated_qty) > 0)) {
          throw new BadRequestException(MSG.SIGNOFF_ALLOCATIONS_EXIST);
        }
        const header = await this.repository.findPurchasePaper(paperId, tx);
        const expected = assertPurchaseToken(header, dto.expectedUpdatedAt);
        await this.dairyTraysRepository.getOrCreateDairyTrayPaper(paperId, tx);
        return {
          header,
          expected,
          signOff: null as { at: Date; headerId: number } | null,
          newToken: null as Date | null,
        };
      },
      plan: (context, tx) => ({
        changed: !context.header?.signed_off_at,
        write: async () => {
          if (!context.signOff) return;
          const { at } = context.signOff;
          if (context.header) {
            await this.repository.recordSignOff(
              context.header.id,
              actor.id,
              at,
              context.newToken!,
              tx,
            );
          }
        },
        // PD-86 (C2): only a real sign-off change writes the audit row.
        audit: () => {
          if (!context.signOff) return null;
          const { at, headerId } = context.signOff;
          return {
            entity: 'purchase_paper',
            entityId: headerId,
            paperId,
            action: AUDIT_ACTIONS.PURCHASE_ZERO_ALLOCATION_SIGNED_OFF,
            userId: actor.id,
            details: {
              before: { signedOffAt: null },
              after: { signedOffAt: at },
            },
          };
        },
      }),
      currentToken: ({ header }) => header?.updated_at ?? null,
      advanceToken: async (context, tx) => {
        if (context.header) {
          const touch = await this.repository.touchPurchasePaperIfTokenMatches(
            context.header.id,
            context.expected!,
            tx,
          );
          if (touch.count !== 1)
            throw new ConflictException(STALE_DATA_MESSAGE);
          context.newToken = touch.touchedAt;
          if (context.header.signed_off_at) return touch.touchedAt;
          const at = new Date();
          context.signOff = { at, headerId: context.header.id };
          return touch.touchedAt;
        }
        const at = new Date();
        const created = await this.repository.createPurchasePaper(
          paperId,
          { at, by: actor.id },
          tx,
        );
        context.signOff = { at, headerId: created.id };
        context.newToken = created.updated_at;
        return created.updated_at;
      },
      buildResponse: (context, result) => {
        const signedOffAt =
          context.header?.signed_off_at ?? context.signOff?.at ?? null;
        return {
          success: true,
          changed: result.changed,
          token: result.token,
          purchasePaperUpdatedAt: result.token,
          signedOffAt,
        };
      },
    });
  }
}
