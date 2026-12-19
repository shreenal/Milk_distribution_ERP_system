import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../../prisma/prisma.module.js';
import { ClientAdjustmentsController } from './client-adjustments.controller.js';
import { ClientAdjustmentsService } from './client-adjustments.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ClientAdjustmentsController],
  providers: [ClientAdjustmentsService],
})
export class ClientAdjustmentsModule {}
