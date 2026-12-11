import { Injectable } from '@nestjs/common';
import {
  DeliverySession,
  OrderPaperStatus,
} from '../../../generated/prisma/client.js';
import { PAPER_STATUS_DESCRIPTOR } from './constants/workflow-status.constants.js';
import { WorkflowStateService } from './workflow-state.service.js';

@Injectable()
export class WorkflowBuilder {
  constructor(private readonly workflowState: WorkflowStateService) {}

  // Flags are advisory only: the backend re-checks every action. They come from
  // the same descriptor the guards use, so a status cannot offer an action the
  // server would refuse to switch on.
  buildPaperWorkflow(status: OrderPaperStatus) {
    const descriptor = PAPER_STATUS_DESCRIPTOR[status];
    return {
      status,
      activeExecutionSession: descriptor.activeExecutionSession,
      canSubmitNight: descriptor.actions.canSubmitNight,
      canSubmitMorning: descriptor.actions.canSubmitMorning,
      canFinalize: descriptor.actions.canFinalize,
      canReopen: descriptor.actions.canReopen,
      // PA-18 / PA-17: advisory flags, like the others (PA-13.2).
      canRevertMorning: descriptor.actions.canRevertMorning,
      canMarkNoOperation: descriptor.actions.canMarkNoOperation,
    };
  }

  buildOrdersWorkflow(status: OrderPaperStatus) {
    return {
      status,
      editable:
        this.workflowState.canEditNightEntries(status) ||
        this.workflowState.canEditMorningEntries(status),
    };
  }

  buildCollectionsWorkflow(status: OrderPaperStatus) {
    return {
      status,
      permissions: {
        canEditNightCollections:
          this.workflowState.canEditNightCollections(status),

        canEditMorningCollections:
          this.workflowState.canEditMorningCollections(status),

        canEditAdminCollections:
          this.workflowState.canAdminEditCollections(status),

        canFinalize: this.workflowState.canFinalize(status),
      },
    };
  }

  buildTraysWorkflow(status: OrderPaperStatus) {
    return {
      status,
      editable: this.workflowState.canEditClientTrays(status),
    };
  }

  buildPurchasesWorkflow(status: OrderPaperStatus) {
    return {
      status,
      editable: this.workflowState.canEditPurchases(status),
    };
  }

  buildDairyTrayTrackingWorkflow(status: OrderPaperStatus) {
    return {
      status,
      editable: this.workflowState.canEditDairyTrays(status),
    };
  }

  buildVehicleAllocationWorkflow(
    status: OrderPaperStatus,
    session: DeliverySession,
  ) {
    return {
      status,
      editable: this.workflowState.canEditVehicleAllocations(status, session),
    };
  }

  buildDistributorTransferWorkflow(status: OrderPaperStatus) {
    return {
      status,
    };
  }

  buildCashSettlementWorkflow(status: OrderPaperStatus) {
    return {
      status,
      permissions: {
        canEditRouteExpenses: this.workflowState.canEditRouteExpenses(status),

        canEditRouteDenominations:
          this.workflowState.canEditRouteDenominations(status),

        canEditDirectCollections:
          this.workflowState.canEditDirectCollections(status),

        canEditBankDeposits: this.workflowState.canEditBankDeposits(status),
      },
    };
  }
}
