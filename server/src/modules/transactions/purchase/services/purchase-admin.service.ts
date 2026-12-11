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
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { OrderPaperStatus } from '../../../../generated/prisma/client.js';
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

  // private assertToken(
  //   existing: { updated_at: Date } | null,
  //   expected: string | null,
  // ) {
  //   let exp: Date | null = null;
  //   if (expected !== null) {
  //     exp = new Date(expected);
  //     if (Number.isNaN(exp.getTime())) {
  //       throw new BadRequestException(MSG.INVALID_EXPECTED_UPDATED_AT);
  //     }
  //   }
  //   const ok =
  //     exp === null
  //       ? existing === null
  //       : existing !== null && existing.updated_at.getTime() === exp.getTime();
  //   if (!ok) throw new ConflictException(STALE_DATA_MESSAGE);
  //   return exp;
  // }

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

    const outcome = await runSerializableTransaction(
      this.prisma,
      async (tx) => {
        const paper = await this.repository.findOrderPaperById(paperId, tx);
        if (!paper) throw new NotFoundException(MSG.ORDER_PAPER_NOT_FOUND);
        if (paper.status !== OrderPaperStatus.REOPENED) {
          throw new BadRequestException(MSG.RECALC_ONLY_REOPENED);
        }

        const header = await this.repository.findPurchasePaper(paperId, tx);
        const expected = assertPurchaseToken(header, dto.expectedUpdatedAt);
        const noChange = {
          changes: [] as Record<string, unknown>[],
          response: {
            success: true,
            dryRun,
            changed: false,
            purchasePaperUpdatedAt: header?.updated_at.toISOString() ?? null,
            recalculatedEntries: 0,
            entriesChanged: 0,
            totals: { oldAmount: 0, newAmount: 0, difference: 0 },
            distributors: [] as Record<string, unknown>[],
          },
        };
        if (!header) return noChange;

        const entries = await this.repository.findEntriesForRecalculation(
          header.id,
          tx,
        );
        if (entries.length === 0) return noChange;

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
        if (updates.length === 0) return noChange;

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

        // PD-23 (amended): a dry run reports the same result and writes nothing.
        if (dryRun) {
          return {
            changes: [] as Record<string, unknown>[],
            response: {
              success: true,
              dryRun: true,
              changed: false,
              purchasePaperUpdatedAt: header.updated_at.toISOString(),
              recalculatedEntries: 0,
              entriesChanged: updates.length,
              totals,
              distributors,
            },
          };
        }

        const touch = await this.repository.touchPurchasePaperIfTokenMatches(
          header.id,
          expected!,
          tx,
        );
        if (touch.count !== 1) throw new ConflictException(STALE_DATA_MESSAGE);

        for (const u of updates) {
          await this.repository.updatePurchaseEntry(u.id, u.data, tx);
        }

        // PD-25 (amended): besides the log, one audit entry on the paper.
        await this.repository.createRateRecalculationAudit(
          {
            paperId,
            userId: actor.id,
            reason: dto.reason,
            details: { entriesChanged: updates.length, totals, distributors },
          },
          tx,
        );

        return {
          changes,
          response: {
            success: true,
            dryRun: false,
            changed: true,
            purchasePaperUpdatedAt: touch.touchedAt.toISOString(),
            recalculatedEntries: updates.length,
            entriesChanged: updates.length,
            totals,
            distributors,
          },
        };
      },
    );

    // logged after commit so a serialization retry never logs twice
    for (const c of outcome.changes) {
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
    return outcome.response;
  }

  /** PD-38: confirms "no purchases" for a paper with no allocation at all. */
  async signOffZeroAllocation(
    paperId: number,
    dto: SignOffZeroAllocationDto,
    actor: PurchaseActor,
  ) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const paper = await this.repository.findOrderPaperById(paperId, tx);
      if (!paper) throw new NotFoundException(MSG.ORDER_PAPER_NOT_FOUND);
      if (!this.workflowState.canEditPurchases(paper.status)) {
        throw new BadRequestException(MSG.EDIT_NOT_ALLOWED);
      }

      const allocations = await this.repository.findVehicleAllocationsByPaperId(
        paperId,
        tx,
      );
      if (allocations.some((a) => Number(a.allocated_qty) > 0)) {
        throw new BadRequestException(MSG.SIGNOFF_ALLOCATIONS_EXIST);
      }

      const header = await this.repository.findPurchasePaper(paperId, tx);
      const expected = assertPurchaseToken(header, dto.expectedUpdatedAt);

      await this.dairyTraysRepository.getOrCreateDairyTrayPaper(paperId, tx);

      if (header?.signed_off_at) {
        return {
          success: true,
          changed: false,
          purchasePaperUpdatedAt: header.updated_at.toISOString(),
          signedOffAt: header.signed_off_at,
        };
      }

      const at = new Date();
      if (header) {
        const touch = await this.repository.touchPurchasePaperIfTokenMatches(
          header.id,
          expected!,
          tx,
        );
        if (touch.count !== 1) throw new ConflictException(STALE_DATA_MESSAGE);
        await this.repository.recordSignOff(
          header.id,
          actor.id,
          at,
          touch.touchedAt,
          tx,
        );
        return {
          success: true,
          changed: true,
          purchasePaperUpdatedAt: touch.touchedAt.toISOString(),
          signedOffAt: at,
        };
      }

      const created = await this.repository.createPurchasePaper(
        paperId,
        { at, by: actor.id },
        tx,
      );
      return {
        success: true,
        changed: true,
        purchasePaperUpdatedAt: created.updated_at.toISOString(),
        signedOffAt: at,
      };
    });
  }
}
