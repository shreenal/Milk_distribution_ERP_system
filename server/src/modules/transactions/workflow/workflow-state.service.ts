import { Injectable, BadRequestException } from '@nestjs/common';

import {
  DeliverySession,
  OrderPaperStatus,
} from '../../../generated/prisma/client.js';
import { PAPER_STATUS_DESCRIPTOR } from './constants/workflow-status.constants.js';
import { canTransition } from './guards/workflow-status.guard.js';
import type { PaperEditableModule } from './types/workflow.types.js';

@Injectable()
export class WorkflowStateService {
  validateTransition(
    currentStatus: OrderPaperStatus,
    targetStatus: OrderPaperStatus,
  ): void {
    // const transitions: Record<OrderPaperStatus, OrderPaperStatus[]> = {
    //   [OrderPaperStatus.DRAFT]: [OrderPaperStatus.NIGHT_SUBMITTED],

    //   [OrderPaperStatus.NIGHT_SUBMITTED]: [OrderPaperStatus.MORNING_SUBMITTED],

    //   // PA-18: an admin can step a morning-submitted paper back to night-submitted.
    //   [OrderPaperStatus.MORNING_SUBMITTED]: [
    //     OrderPaperStatus.FINALIZED,
    //     OrderPaperStatus.NIGHT_SUBMITTED,
    //   ],

    //   [OrderPaperStatus.FINALIZED]: [OrderPaperStatus.REOPENED],

    //   [OrderPaperStatus.REOPENED]: [OrderPaperStatus.FINALIZED],
    // };

    // const allowed = transitions[currentStatus];

    if (!canTransition(currentStatus, targetStatus)) {
      throw new BadRequestException(
        `Cannot transition from ${currentStatus} to ${targetStatus}`,
      );
    }
  }

  /**
   * Business lifecycle invariant:
   *
   * ordered_qty is editable only during DRAFT.
   *
   * It represents the client's requested quantity and is used for
   * Vehicle Allocation planning.
   *
   * delivered_qty is the actual quantity delivered to the client.
   * It is recorded during the completion phase and may be corrected
   * while a finalized paper is REOPENED.
   *
   * Reopening therefore permits correction of delivery results without
   * reopening or recalculating the historical Vehicle Allocation plan.
   */
  canEditNightEntries(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'NIGHT_ENTRIES');
  }

  canEditMorningEntries(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'MORNING_ENTRIES');
  }

  canEditNightCollections(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'NIGHT_COLLECTIONS');
  }

  canEditMorningCollections(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'MORNING_COLLECTIONS');
  }

  canEditClientTrays(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'CLIENT_TRAYS');
  }

  canEditEmployeeCollections(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'EMPLOYEE_COLLECTIONS');
  }

  canAdminEditCollections(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'ADMIN_COLLECTIONS');
  }

  canEditVehicleAllocations(
    status: OrderPaperStatus,
    session: DeliverySession,
  ): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].editableExecutionSessions.includes(
      session,
    );
  }

  canEditPurchases(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'PURCHASES');
  }

  canEditRouteExpenses(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'ROUTE_EXPENSES');
  }

  canEditRouteDenominations(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'ROUTE_DENOMINATIONS');
  }

  canEditDirectCollections(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'DIRECT_COLLECTIONS');
  }

  canEditBankDeposits(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'BANK_DEPOSITS');
  }

  canEditDairyTrays(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'DAIRY_TRAYS');
  }

  canEditDistributorTransfers(status: OrderPaperStatus): boolean {
    return this.canEditModule(status, 'DISTRIBUTOR_TRANSFERS');
  }

  // private isActiveExecutionSession(
  //   status: OrderPaperStatus,
  //   session: DeliverySession,
  // ): boolean {
  //   switch (status) {
  //     case OrderPaperStatus.DRAFT:
  //       // VA-2.1: NIGHT and MORNING are planned independently while DRAFT.
  //       return true;

  //     case OrderPaperStatus.NIGHT_SUBMITTED:
  //       return session === DeliverySession.MORNING;

  //     default:
  //       return false;
  //   }
  // }

  shouldValidateVehicleAllocations(
    status: OrderPaperStatus,
    session: DeliverySession,
  ): boolean {
    return this.canEditVehicleAllocations(status, session);
  }

  shouldValidatePurchases(status: OrderPaperStatus): boolean {
    return this.canEditPurchases(status);
  }

  shouldValidateDeliveredQuantity(status: OrderPaperStatus): boolean {
    return this.canEditMorningEntries(status);
  }

  shouldValidateClientTrays(status: OrderPaperStatus): boolean {
    return this.canEditClientTrays(status);
  }

  shouldValidateEmployeeCollections(status: OrderPaperStatus): boolean {
    return this.canEditEmployeeCollections(status);
  }

  shouldValidateDairyTrayTracking(status: OrderPaperStatus): boolean {
    return this.canEditDairyTrays(status);
  }

  canFinalize(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].actions.canFinalize;
  }

  canMarkNoOperation(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].actions.canMarkNoOperation;
  }

  canRevertMorning(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].actions.canRevertMorning;
  }

  allowsDraftStructuralEdits(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.draftOnlyStructuralEdits;
  }

  allowsAdminRepricing(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.allowsAdminRepricing;
  }

  allowsNewLinesOnMorningSave(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.allowsNewLinesOnMorningSave;
  }

  keepsStoredFinalPricing(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.keepsStoredFinalPricing;
  }

  usesOrderedQtyUntilMorningSave(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.usesOrderedQtyUntilMorningSave;
  }

  queuesCascadeOnCorrection(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.queuesCascadeOnCorrection;
  }

  usesReconciliationSummary(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.usesReconciliationSummary;
  }

  isFinalized(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.isFinalized;
  }

  isReopened(status: OrderPaperStatus): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].rules.isReopened;
  }

  // private canEditExecutionModule(
  //   status: OrderPaperStatus,
  //   session: DeliverySession,
  // ): boolean {
  //   if (status === OrderPaperStatus.REOPENED) {
  //     return false;
  //   }

  //   return this.isActiveExecutionSession(status, session);
  // }

  // private canEditCompletionModule(status: OrderPaperStatus): boolean {
  //   return (
  //     status === OrderPaperStatus.NIGHT_SUBMITTED ||
  //     status === OrderPaperStatus.REOPENED
  //   );
  // }

  getActiveExecutionSession(status: OrderPaperStatus): DeliverySession {
    const session = PAPER_STATUS_DESCRIPTOR[status].activeExecutionSession;

    if (session === null) {
      throw new BadRequestException(
        `No active execution session for status ${status}`,
      );
    }

    return session;
  }

  resolveUseOrderedQuantity(
    status: OrderPaperStatus,
    morningEntrySaved: boolean,
  ): boolean {
    return this.usesOrderedQtyUntilMorningSave(status) && !morningEntrySaved;
  }

  private canEditModule(
    status: OrderPaperStatus,
    module: PaperEditableModule,
  ): boolean {
    return PAPER_STATUS_DESCRIPTOR[status].editable.includes(module);
  }
}
