import { Module } from '@nestjs/common';
import { CheckoutController } from '@/modules/checkout/controllers/checkout.controller.js';
import { WebhooksController } from '@/modules/checkout/controllers/webhooks.controller.js';
import { CheckoutService } from '@/modules/checkout/services/checkout.service.js';
import { EventRefundsService } from '@/modules/checkout/services/event-refunds.service.js';
import { PaymentEventsService } from '@/modules/checkout/services/payment-events.service.js';
import { ReconciliationService } from '@/modules/checkout/services/reconciliation.service.js';
import { RefundsService } from '@/modules/checkout/services/refunds.service.js';
import { ReturnsService } from '@/modules/checkout/services/returns.service.js';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';

@Module({
  imports: [InventoryModule],
  controllers: [CheckoutController, WebhooksController],
  providers: [
    CheckoutService,
    PaymentEventsService,
    RefundsService,
    EventRefundsService,
    ReturnsService,
    ReconciliationService,
  ],
  exports: [CheckoutService, EventRefundsService, ReturnsService],
})
export class CheckoutModule {}
