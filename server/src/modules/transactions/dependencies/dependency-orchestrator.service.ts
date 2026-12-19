import { BadRequestException, Injectable } from '@nestjs/common';

import {
  BusinessDependency,
  DEPENDENCY_TYPES,
  DEPENDENCY_SCOPES,
  DependencyModule,
  DependencyTrigger,
  DEPENDENCY_IDS,
} from '../dependencies/dependency.constant.js';

import { ClientTraysPropagationService } from '../client-trays/services/client-trays-propagation.service.js';
import { DairyTraysPropagationService } from '../dairy-trays/services/dairy-trays-propagation.service.js';
import { DistributorTransferPropagationService } from '../distributor-transfer/services/distributor-transfer-propagation.service.js';

import { OrderPaperStatus, Prisma } from '../../../generated/prisma/client.js';
import { WorkflowStateService } from '../workflow/workflow-state.service.js';
import { BUSINESS_DEPENDENCY_REGISTER } from './dependency-register.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
import { PROPAGATION_OUTBOX_TYPES } from '../propagation-queue/propagation-queue.constants.js';

export interface DependencyExecutionContext {
  paperId: number;
  sheetId?: number;
  paperStatus?: OrderPaperStatus; // NEW
  tx: Prisma.TransactionClient;
}

@Injectable()
export class DependencyOrchestratorService {
  constructor(
    private readonly clientTraysPropagationService: ClientTraysPropagationService,
    private readonly dairyTraysPropagationService: DairyTraysPropagationService,
    private readonly distributorTransferPropagationService: DistributorTransferPropagationService,
    private readonly propagationOutboxRepository: PropagationOutboxRepository,
    private readonly workflowState: WorkflowStateService,
  ) {}

  async execute(
    source: DependencyModule,
    trigger: DependencyTrigger,
    context: DependencyExecutionContext,
  ): Promise<void> {
    const dependencies = BUSINESS_DEPENDENCY_REGISTER.filter(
      (dependency) =>
        dependency.source === source &&
        dependency.trigger === trigger &&
        dependency.type === DEPENDENCY_TYPES.PROPAGATION,
    );

    for (const dependency of dependencies) {
      await this.executeDependency(dependency, context);
    }
  }

  private async executeDependency(
    dependency: BusinessDependency,
    context: DependencyExecutionContext,
  ): Promise<void> {
    switch (dependency.id) {
      case DEPENDENCY_IDS.ORDERS_TO_CLIENT_TRAYS_PROPAGATION:
        await this.executeOrdersToClientTrays(dependency, context);
        break;

      case DEPENDENCY_IDS.PURCHASE_TO_DAIRY_TRAYS_PROPAGATION:
        await this.executePurchaseToDairyTrays(dependency, context);
        break;

      case DEPENDENCY_IDS.PAPER_TO_CLIENT_TRAYS_PROPAGATION:
        await this.executePaperToClientTrays(dependency, context);
        break;

      case DEPENDENCY_IDS.PAPER_TO_DAIRY_TRAYS_PROPAGATION:
        await this.executePaperToDairyTrays(dependency, context);
        break;

      case DEPENDENCY_IDS.PAPER_TO_DISTRIBUTOR_TRANSFER_PROPAGATION:
        await this.executePaperToDistributorTransfer(dependency, context);
        break;

      default:
        throw new BadRequestException(
          `No propagation handler registered for dependency ${dependency.id}`,
        );
    }
  }

  private async executeOrdersToClientTrays(
    dependency: BusinessDependency,
    context: DependencyExecutionContext,
  ): Promise<void> {
    if (dependency.scope !== DEPENDENCY_SCOPES.CURRENT) {
      throw new Error(`Invalid scope for ${dependency.id}: expected CURRENT`);
    }

    if (context.sheetId === undefined) {
      throw new Error(
        'sheetId is required for Orders → Client Trays propagation',
      );
    }

    await this.clientTraysPropagationService.recalculateFromSheet(
      context.sheetId,
      context.tx,
    );

    // CT-15.1: refuse the change if a later sheet could no longer cover its
    // own returns (the dry run throws a 409 with details). Runs in every
    // status; for the latest sheet it is a single "no later sheet" lookup.
    await this.clientTraysPropagationService.assertNoForwardReturnConflicts(
      context.sheetId,
      context.tx,
    );

    // The background cascade is queued only for a REOPENED paper; before
    // that, finalize queues the forward propagation (PA-8.7).
    if (
      context.paperStatus !== undefined &&
      this.workflowState.queuesCascadeOnCorrection(context.paperStatus)
    ) {
      await this.propagationOutboxRepository.enqueue(
        PROPAGATION_OUTBOX_TYPES.CLIENT_TRAYS_CASCADE_FROM_SHEET,
        context.paperId,
        context.sheetId,
        context.tx,
      );
    }
  }

  private async executePurchaseToDairyTrays(
    dependency: BusinessDependency,
    context: DependencyExecutionContext,
  ): Promise<void> {
    if (dependency.scope !== DEPENDENCY_SCOPES.CURRENT) {
      throw new Error(`Invalid scope for ${dependency.id}: expected CURRENT`);
    }

    await this.dairyTraysPropagationService.recalculateCurrentPaper(
      context.paperId,
      context.tx,
    );
  }

  private async executePaperToClientTrays(
    dependency: BusinessDependency,
    context: DependencyExecutionContext,
  ): Promise<void> {
    if (dependency.scope !== DEPENDENCY_SCOPES.FORWARD) {
      throw new Error(`Invalid scope for ${dependency.id}: expected FORWARD`);
    }

    await this.propagationOutboxRepository.enqueue(
      PROPAGATION_OUTBOX_TYPES.CLIENT_TRAYS_FORWARD,
      context.paperId,
      null,
      context.tx,
    );
  }

  private async executePaperToDairyTrays(
    dependency: BusinessDependency,
    context: DependencyExecutionContext,
  ): Promise<void> {
    if (dependency.scope !== DEPENDENCY_SCOPES.FORWARD) {
      throw new Error(`Invalid scope for ${dependency.id}: expected FORWARD`);
    }

    await this.propagationOutboxRepository.enqueue(
      PROPAGATION_OUTBOX_TYPES.DAIRY_TRAYS_FORWARD,
      context.paperId,
      null,
      context.tx,
    );
  }

  private async executePaperToDistributorTransfer(
    dependency: BusinessDependency,
    context: DependencyExecutionContext,
  ): Promise<void> {
    await this.distributorTransferPropagationService.propagate(
      context.paperId,
      context.tx,
    );
  }
}
