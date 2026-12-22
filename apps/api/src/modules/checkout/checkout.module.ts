import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { CheckoutController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { ReconciliationService } from './reconciliation.service.js';
import { RefundsService } from './refunds.service.js';
import { WebhooksController } from './webhooks.controller.js';

@Module({
  imports: [InventoryModule],
  controllers: [CheckoutController, WebhooksController],
  providers: [CheckoutService, RefundsService, ReconciliationService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
