import { Module } from '@nestjs/common';
import { CheckoutModule } from '../checkout/checkout.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { TicketsService } from '../tickets/tickets.service.js';
import { BuyerGuard } from './buyer.guard.js';
import { BuyerController, StoreController } from './store.controller.js';
import { StoreService } from './store.service.js';

@Module({
  imports: [InventoryModule, CheckoutModule],
  controllers: [StoreController, BuyerController],
  providers: [StoreService, TicketsService, BuyerGuard],
  exports: [StoreService],
})
export class StoreModule {}
