import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { runTransactionSave } from '../../../../common/transactions/transaction-save-pipeline.js';
import {
  Decimal,
  toDecimal,
  toMoney,
} from '../../../../common/utils/money.util.js';
import { formatIsoDate } from '../../paper/paper-date.util.js';
import { PAPER_TRANSACTION_TIMEOUT_MS } from '../../paper/paper.constants.js';
import { OrdersRepository } from '../orders.repository.js';
import { FinalBillingService } from './final-billing.service.js';
import { RepriceOrdersDto } from '../dto/reprice-orders.dto.js';
import { STALE_DATA_MESSAGE } from '../orders.constants.js';
import { WorkflowStateService } from '../../workflow/workflow-state.service.js';
import type { DeliveredRow } from '../../../../types/order.types.js';

type ClientSummary = {
  clientId: number;
  clientName: string;
  linesChanged: number;
  oldAmount: Decimal;
  newAmount: Decimal;
};

/**
 * OD-17: re-prices the delivered lines of a REOPENED paper at the rates that
 * apply on its sale date. For correcting a rate that was entered late (the
 * rate guard, OD-10.8, only lets the late rate in once the paper is reopened).
 */
@Injectable()
export class OrderRepriceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ordersRepository: OrdersRepository,
    private readonly finalBilling: FinalBillingService,
    private readonly workflowState: WorkflowStateService,
  ) {}

  async reprice(paperId: number, dto: RepriceOrdersDto, actor: { id: number }) {
    const dryRun = dto.dryRun === true;

    return runTransactionSave(
      this.prisma,
      {
        loadContext: async (tx) => {
          const paper = await this.ordersRepository.findPaperForReprice(
            paperId,
            tx,
          );
          if (!paper) throw new NotFoundException('Order paper not found');
          if (!this.workflowState.allowsAdminRepricing(paper.status)) {
            throw new BadRequestException(
              `Only a REOPENED paper can be repriced (paper is ${paper.status})`,
            );
          }

          const saleDate = formatIsoDate(paper.sale_date);
          const lines = await this.ordersRepository.getDeliveredLinesForReprice(
            paperId,
            tx,
          );
          const rateMap = await this.ordersRepository.getSellingRatesBatch(
            lines.map((l) => ({
              clientId: l.client_id,
              productLinkId: l.product_link_id,
            })),
            paper.sale_date,
            tx,
          );

          const problems: string[] = [];
          const rows: DeliveredRow[] = [];
          const lineChanges: Prisma.InputJsonObject[] = [];
          const clients = new Map<number, ClientSummary>();
          const sheetIds = new Set<number>();
          let oldTotal = new Decimal(0);
          let newTotal = new Decimal(0);

          for (const line of lines) {
            const rate = rateMap.get(
              `${line.client_id}_${line.product_link_id}`,
            );
            if (rate === null || rate === undefined) {
              problems.push(
                `No rate configured for ${line.master_client.name} / ${line.product_label} on ${saleDate}`,
              );
              continue;
            }

            // GST is never re-read from today's product (OD-9.6).
            const gstPercentage = Number(
              line.final_gst_percentage ?? line.master_product.gst_percentage,
            );
            const billing = this.finalBilling.calculate(
              Number(line.delivered_qty),
              Number(rate),
              gstPercentage,
              Number(line.pricing_quantity),
            );

            const oldRate = Number(line.final_selling_rate ?? 0);
            const oldAmount = Number(line.final_bill_amount ?? 0);
            if (
              oldRate === Number(rate) &&
              oldAmount === billing.finalBillAmount
            ) {
              continue;
            }

            rows.push({
              order_sheet_id: line.order_sheet_id,
              client_id: line.client_id,
              product_link_id: line.product_link_id,
              delivered_qty: Number(line.delivered_qty),
              final_selling_rate: Number(rate),
              final_gst_percentage: gstPercentage,
              final_gst_amount: billing.gstAmount,
              final_taxable_amount: billing.taxableAmount,
              final_bill_amount: billing.finalBillAmount,
            });
            sheetIds.add(line.order_sheet_id);

            const summary = clients.get(line.client_id) ?? {
              clientId: line.client_id,
              clientName: line.master_client.name,
              linesChanged: 0,
              oldAmount: new Decimal(0),
              newAmount: new Decimal(0),
            };
            summary.linesChanged += 1;
            summary.oldAmount = summary.oldAmount.plus(toDecimal(oldAmount));
            summary.newAmount = summary.newAmount.plus(
              toDecimal(billing.finalBillAmount),
            );
            clients.set(line.client_id, summary);
            oldTotal = oldTotal.plus(toDecimal(oldAmount));
            newTotal = newTotal.plus(toDecimal(billing.finalBillAmount));

            lineChanges.push({
              itemId: line.id,
              clientId: line.client_id,
              product: line.product_label,
              delivered: Number(line.delivered_qty),
              oldRate,
              newRate: Number(rate),
              oldAmount,
              newAmount: billing.finalBillAmount,
            });
          }

          // All or nothing: one missing rate and nothing is changed.
          if (problems.length > 0) {
            throw new BadRequestException({
              message: 'Reprice failed. Nothing was changed',
              details: [...new Set(problems)],
            });
          }

          // B10: a no-operation route rejects every Orders modification.
          if (sheetIds.size > 0) {
            const sheets = await this.ordersRepository.findSheetsByIds(
              [...sheetIds],
              tx,
            );
            if (sheets.some((sheet) => sheet.no_operation)) {
              throw new BadRequestException(
                'A route with changed lines is marked as no-operation. Unmark it before repricing.',
              );
            }
          }

          const clientList = [...clients.values()]
            .sort((a, b) => a.clientName.localeCompare(b.clientName))
            .map((c) => ({
              clientId: c.clientId,
              clientName: c.clientName,
              linesChanged: c.linesChanged,
              oldAmount: toMoney(c.oldAmount),
              newAmount: toMoney(c.newAmount),
              difference: toMoney(c.newAmount.minus(c.oldAmount)),
            }));
          const totals = {
            oldAmount: toMoney(oldTotal),
            newAmount: toMoney(newTotal),
            difference: toMoney(newTotal.minus(oldTotal)),
          };

          return {
            saleDate,
            linesChecked: lines.length,
            rows,
            lineChanges,
            sheetIds,
            clientList,
            totals,
          };
        },
        plan: (context, tx) => ({
          changed: context.rows.length > 0 && !dryRun,
          write: async () => {
            // Open Orders screens must go stale (OD-12): the token of each
            // touched sheet is moved by advanceToken.
            await this.ordersRepository.updateDeliveredEntriesBatch(
              context.rows,
              tx,
            );

            await this.ordersRepository.createRepriceAudit(
              {
                paperId,
                userId: actor.id,
                reason: dto.reason,
                details: {
                  saleDate: context.saleDate,
                  linesChanged: context.rows.length,
                  totals: context.totals,
                  clients: context.clientList,
                  lines: context.lineChanges,
                },
              },
              tx,
            );
          },
        }),
        currentToken: () => null,
        advanceToken: async (context, tx) => {
          // Open Orders screens must go stale (OD-12): move each touched
          // sheet's token.
          const tokens = await this.ordersRepository.getSheetTokens(
            [...context.sheetIds],
            tx,
          );
          for (const sheetId of context.sheetIds) {
            const touch =
              await this.ordersRepository.touchOrderItemsIfUnchanged(
                sheetId,
                tokens.get(sheetId) ?? null,
                tx,
              );
            if (touch.count !== 1)
              throw new ConflictException(STALE_DATA_MESSAGE);
          }
          return null;
        },
        buildResponse: (context, result) => ({
          success: true,
          dryRun,
          changed: result.changed,
          token: null as string | null,
          paperId,
          saleDate: context.saleDate,
          linesChecked: context.linesChecked,
          linesChanged: context.rows.length,
          totals: context.totals,
          clients: context.clientList,
        }),
      },
      { timeoutMs: PAPER_TRANSACTION_TIMEOUT_MS },
    );
  }
}
