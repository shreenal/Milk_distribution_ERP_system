import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
  HttpException,
} from '@nestjs/common';

import { OrdersRepository } from './orders.repository.js';
import {
  SaveMorningEntriesDto,
  ExplicitMorningEntry,
} from './dto/save-morning-entries.dto.js';
import {
  SaveNightEntriesDto,
  ExplicitNightEntry,
} from './dto/save-night-entries.dto.js';
import { OrdersBuilder } from './order.builder.js';
import { WorkflowBuilder } from '../workflow/workflow.builder.js';
import { OrdersValidationService } from './services/orders-validation.service.js';
import { Prisma, SupplyCategory } from '../../../generated/prisma/client.js';
import {
  STALE_DATA_MESSAGE,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from './orders.constants.js';

import { PrismaService } from '../../../prisma/prisma.service.js';
import { WorkflowStateService } from '../workflow/workflow-state.service.js';
import { AddProductDto } from './dto/add-product.dto.js';
import { BillingService } from './services/billing.service.js';
import { DependencyOrchestratorService } from '../dependencies/dependency-orchestrator.service.js';
import {
  DEPENDENCY_MODULES,
  DEPENDENCY_TRIGGERS,
} from '../dependencies/dependency.constant.js';

import { runTransactionSave } from '../../../common/transactions/transaction-save-pipeline.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';
import { optimisticConcurrency } from '../../../common/transactions/optimistic-concurrency.service.js';
import { AUDIT_ACTIONS } from '../../../common/audit/audit-actions.constants.js';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly ordersBuilder: OrdersBuilder,
    private readonly validationService: OrdersValidationService,
    private readonly billingService: BillingService,
    private readonly prisma: PrismaService,
    private readonly workflowState: WorkflowStateService,
    private readonly workflowBuilder: WorkflowBuilder,
    private readonly dependencyOrchestrator: DependencyOrchestratorService,
  ) {}

  async getAvailableProducts(category: SupplyCategory) {
    return this.ordersRepository.findAvailableProducts(category);
  }

  // B10: a no-operation route rejects every edit.
  private assertNotNoOperation(sheet: { no_operation: boolean }): void {
    if (sheet.no_operation) {
      throw new BadRequestException(
        'This route is marked as no-operation. Unmark it before editing.',
      );
    }
  }

  // Read-only comparison. Does NOT advance the token (used so no-op saves can still 409 when stale).
  private assertTokenMatches(
    current: Date | null,
    expected: string | null,
  ): Date | null {
    return optimisticConcurrency.assertTokenMatches(current, expected, {
      mismatch: () => new ConflictException(STALE_DATA_MESSAGE),
    });
  }

  // Atomic compare-and-advance. Only called when data is actually going to change.
  private async touchToken(
    sheetId: number,
    expected: string | null,
    tx: Prisma.TransactionClient,
  ): Promise<Date> {
    const res = await this.ordersRepository.touchOrderItemsIfUnchanged(
      sheetId,
      optimisticConcurrency.parseExpectedUpdatedAt(expected),
      tx,
    );
    if (res.count !== 1) throw new ConflictException(STALE_DATA_MESSAGE);
    return res.touchedAt;
  }

  async getSheetService(sheetId: number) {
    return runReadSnapshot(this.prisma, async (tx) => {
      const sheet = await this.ordersRepository.findSheetById(sheetId, tx);
      if (!sheet) throw new NotFoundException(ERROR_MESSAGES.SHEET_NOT_FOUND);

      const [
        milkProducts,
        nonMilkProducts,
        milkClients,
        nonMilkClients,
        sheetItems,
      ] = await Promise.all([
        this.ordersRepository.getProductsForSheet(
          sheetId,
          SupplyCategory.MILK,
          tx,
        ),
        this.ordersRepository.getProductsForSheet(
          sheetId,
          SupplyCategory.NON_MILK,
          tx,
        ),
        this.ordersRepository.getClientsForSheetDisplay(
          sheet.id,
          sheet.group_id,
          SupplyCategory.MILK,
          tx,
        ),
        this.ordersRepository.getClientsForSheetDisplay(
          sheet.id,
          sheet.group_id,
          SupplyCategory.NON_MILK,
          tx,
        ),
        this.ordersRepository.getSheetItems(sheet.id, tx),
      ]);
      const workflow = this.workflowBuilder.buildOrdersWorkflow(
        sheet.order_paper.status,
      );

      const itemsUpdatedAt = sheet.order_items_updated_at;

      const morningEntrySaved = sheet.order_morning_entry_saved_at !== null;

      const orderBilling = this.ordersBuilder.buildOrderBillingSection(
        {
          milkProducts,
          nonMilkProducts,
          milkClients,
          nonMilkClients,
          sheetItems,
        },
        sheet.order_paper.status,
        morningEntrySaved,
      );
      return { sheet, workflow, itemsUpdatedAt, ...orderBilling };
    });
  }

  async getSheetItemsService(sheetId: number, role = 'EMPLOYEE') {
    const sheet = await this.ordersRepository.findSheetById(sheetId);
    if (!sheet) throw new NotFoundException(ERROR_MESSAGES.SHEET_NOT_FOUND);
    const items = await this.ordersRepository.getSheetItems(sheetId);
    if (role === 'ADMIN') return items;
    // B6: rates and bill amounts are hidden from non-ADMIN callers.
    return items.map((item) => ({
      ...item,
      night_selling_rate: 0,
      night_bill_amount: 0,
      final_selling_rate: 0,
      final_taxable_amount: 0,
      final_gst_amount: 0,
      final_bill_amount: 0,
    }));
  }

  async addProductToSheet(
    sheetId: number,
    dto: AddProductDto,
    actorId: number,
  ) {
    const { token } = await runTransactionSave(this.prisma, {
      loadContext: async (tx) => {
        const sheet = await this.ordersRepository.findSheetById(sheetId, tx);
        if (!sheet) throw new NotFoundException(ERROR_MESSAGES.SHEET_NOT_FOUND);
        this.assertNotNoOperation(sheet);
        if (!this.workflowState.canEditNightEntries(sheet.order_paper.status)) {
          throw new BadRequestException(
            'Products can only be added while the paper is in DRAFT',
          );
        }
        // Decision 19: product add participates in the order-items token.
        this.assertTokenMatches(
          sheet.order_items_updated_at,
          dto.expectedUpdatedAt,
        );
        const existingLink = await this.ordersRepository.getSheetProductLink(
          sheetId,
          dto.productId,
          tx,
        );
        if (existingLink) {
          throw new BadRequestException('Product already exists in this sheet');
        }
        await this.validationService.validateProduct(dto.productId, tx);
        return { sheet };
      },
      plan: ({ sheet }, tx) => ({
        changed: true,
        write: async () => {
          await this.ordersRepository.createSheetProduct(
            { order_sheet_id: sheetId, product_id: dto.productId },
            tx,
          );
        },
        audit: {
          entity: 'order_sheet',
          entityId: sheetId,
          paperId: sheet.order_paper_id,
          action: AUDIT_ACTIONS.ORDER_PRODUCT_ADDED,
          userId: actorId,
          details: { productId: dto.productId },
        },
      }),
      currentToken: ({ sheet }) => sheet.order_items_updated_at,
      advanceToken: async (_context, tx) =>
        this.touchToken(sheetId, dto.expectedUpdatedAt, tx),
      buildResponse: (_context, result) => ({ token: result.token }),
    });

    // Full sheet response carries the new itemsUpdatedAt.
    const view = await this.getSheetService(sheetId);
    return { ...view, success: true, changed: true, token };
  }

  async removeProductFromSheet(
    sheetId: number,
    productId: number,
    expectedUpdatedAt: string | null,
    actorId: number,
  ) {
    const { token } = await runTransactionSave(this.prisma, {
      loadContext: async (tx) => {
        const sheet = await this.ordersRepository.findSheetById(sheetId, tx);
        if (!sheet) throw new NotFoundException(ERROR_MESSAGES.SHEET_NOT_FOUND);
        this.assertNotNoOperation(sheet);
        if (!this.workflowState.canEditNightEntries(sheet.order_paper.status)) {
          throw new BadRequestException(
            'Products can only be removed while the paper is in DRAFT',
          );
        }
        // Decision 19.
        this.assertTokenMatches(
          sheet.order_items_updated_at,
          expectedUpdatedAt,
        );
        const product = await this.ordersRepository.getProductWithGroup(
          productId,
          tx,
        );
        if (product.show_by_default) {
          throw new BadRequestException('Default products cannot be removed');
        }
        const hasRealOrders = await tx.order_sheet_items.findFirst({
          where: {
            order_sheet_id: sheetId,
            product_id: productId,
            ordered_qty: { gt: 0 },
          },
          select: { id: true },
        });
        if (hasRealOrders) {
          throw new BadRequestException(
            'Cannot remove a product that already has ordered quantities. Set quantities to 0 first.',
          );
        }
        return { sheet };
      },
      plan: ({ sheet }, tx) => ({
        changed: true,
        write: async () => {
          const link = await this.ordersRepository.deleteSheetProduct(
            sheetId,
            productId,
            tx,
          );
          const lines = await this.ordersRepository.deleteSheetItems(
            sheetId,
            productId,
            tx,
          );
          if (link.count === 0 && lines.count === 0) {
            throw new BadRequestException('Product not found in this sheet');
          }
        },
        audit: {
          entity: 'order_sheet',
          entityId: sheetId,
          paperId: sheet.order_paper_id,
          action: AUDIT_ACTIONS.ORDER_PRODUCT_REMOVED,
          userId: actorId,
          details: { productId },
        },
      }),
      currentToken: ({ sheet }) => sheet.order_items_updated_at,
      advanceToken: async (_context, tx) =>
        this.touchToken(sheetId, expectedUpdatedAt, tx),
      buildResponse: (_context, result) => ({ token: result.token }),
    });

    const view = await this.getSheetService(sheetId);
    return { ...view, success: true, changed: true, token };
  }

  async saveNightEntriesService(
    sheetId: number,
    entries: SaveNightEntriesDto[],
    expectedUpdatedAt: string | null,
    actorId: number,
  ) {
    try {
      const effective = entries.filter(
        (e): e is ExplicitNightEntry =>
          e.orderedQty !== undefined && e.orderedQty !== null,
      );

      this.validationService.validateNoDuplicates(effective);
      for (const e of effective)
        this.validationService.validateOrderedQuantity(Number(e.orderedQty));

      return await runTransactionSave(this.prisma, {
        loadContext: async (tx) => {
          const sheet = await this.ordersRepository.findSheetById(sheetId, tx);
          if (!sheet)
            throw new NotFoundException(ERROR_MESSAGES.SHEET_NOT_FOUND);
          this.assertNotNoOperation(sheet);
          if (
            !this.workflowState.canEditNightEntries(sheet.order_paper.status)
          ) {
            throw new BadRequestException(
              ERROR_MESSAGES.CANNOT_EDIT_NIGHT(sheet.order_paper.status),
            );
          }
          // OD-12.8: token compared first; stale = 409 even for a no-op.
          this.assertTokenMatches(
            sheet.order_items_updated_at,
            expectedUpdatedAt,
          );
          if (effective.length === 0) {
            return {
              sheet,
              processed: [] as ExplicitNightEntry[],
              existingItemMap: new Map() as Awaited<
                ReturnType<OrdersRepository['findSheetItemsByProductBatch']>
              >,
            };
          }
          await this.validationService.validateEntriesBatch(
            effective,
            sheet.group_id,
            tx,
            false,
          );
          const existingItemMap =
            await this.ordersRepository.findSheetItemsByProductBatch(
              sheetId,
              effective.map((e) => ({
                clientId: e.clientId,
                productId: e.productId,
              })),
              tx,
            );
          const hasLine = (e: ExplicitNightEntry) =>
            existingItemMap.has(`${e.clientId}_${e.productId}`);
          const newLines = effective.filter(
            (e) => !hasLine(e) && Number(e.orderedQty) > 0,
          );
          if (newLines.length > 0) {
            await this.validationService.validateEntriesBatch(
              newLines,
              sheet.group_id,
              tx,
              true,
            );
          }
          const processed = effective.filter(
            (e) => hasLine(e) || Number(e.orderedQty) > 0,
          );
          if (processed.length > 0) {
            await this.validationService.validateProductsOnSheet(
              sheetId,
              processed.map((e) => e.productId),
              tx,
            );
          }
          return { sheet, processed, existingItemMap };
        },
        plan: ({ sheet, processed, existingItemMap }, tx) => {
          if (processed.length === 0) {
            return { changed: false, write: async () => {} };
          }
          return {
            changed: true,
            write: async () => {
              const trayRules = await this.billingService.getTrayRulesOnce(tx);
              await this.billingService.saveNightEntriesBatch(
                tx,
                sheet,
                sheetId,
                processed,
                trayRules,
                existingItemMap,
              );
              await this.dependencyOrchestrator.execute(
                DEPENDENCY_MODULES.ORDERS,
                DEPENDENCY_TRIGGERS.ON_SAVE,
                {
                  paperId: sheet.order_paper_id,
                  sheetId,
                  paperStatus: sheet.order_paper.status,
                  tx,
                },
              );
            },
            // D1: every real save of Orders writes an audit row.
            audit: {
              entity: 'order_sheet',
              entityId: sheetId,
              paperId: sheet.order_paper_id,
              action: AUDIT_ACTIONS.ORDERS_NIGHT_SAVED,
              userId: actorId,
              details: {
                entries: processed.map((e) => ({
                  clientId: e.clientId,
                  productId: e.productId,
                  orderedQty: Number(e.orderedQty),
                })),
              },
            },
          };
        },
        currentToken: ({ sheet }) => sheet.order_items_updated_at,
        advanceToken: async (_context, tx) =>
          this.touchToken(sheetId, expectedUpdatedAt, tx),
        buildResponse: (_context, result) => ({
          success: true,
          changed: result.changed,
          token: result.token,
          message: SUCCESS_MESSAGES.NIGHT_ENTRIES_SAVED,
          itemsUpdatedAt: result.token,
        }),
      });
    } catch (error) {
      if (!(error instanceof HttpException)) {
        this.logger.error(
          `Failed to save night entries for sheet ${sheetId}`,
          error,
        );
      }
      throw error;
    }
  }

  async saveMorningEntriesService(
    sheetId: number,
    entries: SaveMorningEntriesDto[],
    expectedUpdatedAt: string | null,
    actorId: number,
  ) {
    try {
      const effective = entries.filter(
        (e): e is ExplicitMorningEntry =>
          e.deliveredQty !== undefined && e.deliveredQty !== null,
      );

      this.validationService.validateNoDuplicates(effective);
      for (const e of effective)
        this.validationService.validateDeliveredQuantity(
          Number(e.deliveredQty),
        );

      return await runTransactionSave(this.prisma, {
        loadContext: async (tx) => {
          const sheet = await this.ordersRepository.findSheetById(sheetId, tx);
          if (!sheet)
            throw new NotFoundException(ERROR_MESSAGES.SHEET_NOT_FOUND);
          this.assertNotNoOperation(sheet);
          const status = sheet.order_paper.status;
          if (!this.workflowState.canEditMorningEntries(status)) {
            throw new BadRequestException(
              ERROR_MESSAGES.CANNOT_EDIT_MORNING(status),
            );
          }
          this.assertTokenMatches(
            sheet.order_items_updated_at,
            expectedUpdatedAt,
          );
          if (effective.length === 0) {
            return {
              sheet,
              status,
              processed: [] as ExplicitMorningEntry[],
              existingItemMap: new Map() as Awaited<
                ReturnType<OrdersRepository['findSheetItemsByProductBatch']>
              >,
            };
          }
          await this.validationService.validateEntriesBatch(
            effective,
            sheet.group_id,
            tx,
            false,
          );
          const existingItemMap =
            await this.ordersRepository.findSheetItemsByProductBatch(
              sheetId,
              effective.map((e) => ({
                clientId: e.clientId,
                productId: e.productId,
              })),
              tx,
            );
          const hasLine = (e: ExplicitMorningEntry) =>
            existingItemMap.has(`${e.clientId}_${e.productId}`);
          const newLines = effective.filter(
            (e) => !hasLine(e) && Number(e.deliveredQty) > 0,
          );
          const processed = effective.filter(
            (e) => hasLine(e) || Number(e.deliveredQty) > 0,
          );
          const processedCount = processed.length;
          if (processedCount > 0 && newLines.length > 0) {
            // OD-7.11
            if (!this.workflowState.allowsNewLinesOnMorningSave(status)) {
              throw new BadRequestException(
                ERROR_MESSAGES.NEW_LINE_NOT_ALLOWED_WHEN_REOPENED,
              );
            }
            await this.validationService.validateEntriesBatch(
              newLines,
              sheet.group_id,
              tx,
              true,
            );
            await this.validationService.validateProductsOnSheet(
              sheetId,
              newLines.map((e) => e.productId),
              tx,
            );
          }
          return { sheet, status, processed, existingItemMap };
        },
        plan: ({ sheet, status, processed, existingItemMap }, tx) => {
          if (processed.length === 0) {
            return { changed: false, write: async () => {} };
          }
          return {
            changed: true,
            write: async () => {
              await this.billingService.saveMorningEntriesBatch(
                tx,
                sheet,
                sheetId,
                effective,
                existingItemMap,
              );
              await this.ordersRepository.markOrderMorningEntrySaved(
                sheetId,
                tx,
              );
              await this.dependencyOrchestrator.execute(
                DEPENDENCY_MODULES.ORDERS,
                DEPENDENCY_TRIGGERS.ON_SAVE,
                {
                  paperId: sheet.order_paper_id,
                  sheetId,
                  paperStatus: status,
                  tx,
                },
              );
            },
            // D1: every real save of Orders writes an audit row.
            audit: {
              entity: 'order_sheet',
              entityId: sheetId,
              paperId: sheet.order_paper_id,
              action: AUDIT_ACTIONS.ORDERS_MORNING_SAVED,
              userId: actorId,
              details: {
                // OD-7.14 (C6): only processed lines, as the night save does.
                entries: processed.map((e) => ({
                  clientId: e.clientId,
                  productId: e.productId,
                  deliveredQty: Number(e.deliveredQty),
                })),
              },
            },
          };
        },
        currentToken: ({ sheet }) => sheet.order_items_updated_at,
        advanceToken: async (_context, tx) =>
          this.touchToken(sheetId, expectedUpdatedAt, tx),
        buildResponse: (_context, result) => ({
          success: true,
          changed: result.changed,
          token: result.token,
          message: SUCCESS_MESSAGES.MORNING_ENTRIES_SAVED,
          itemsUpdatedAt: result.token,
        }),
      });
    } catch (error) {
      if (!(error instanceof HttpException)) {
        this.logger.error(
          `Failed to save morning entries for sheet ${sheetId}`,
          error,
        );
      }
      throw error;
    }
  }
}
