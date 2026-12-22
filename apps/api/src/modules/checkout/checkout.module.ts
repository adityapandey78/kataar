import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { CheckoutController } from './controllers/checkout.controller.js';
import { WebhooksController } from './controllers/webhooks.controller.js';
import { CheckoutService } from './services/checkout.service.js';
import { ReconciliationService } from './services/reconciliation.service.js';
import { RefundsService } from './services/refunds.service.js';

@Module({
  imports: [InventoryModule],
  controllers: [CheckoutController, WebhooksController],
  providers: [CheckoutService, RefundsService, ReconciliationService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
