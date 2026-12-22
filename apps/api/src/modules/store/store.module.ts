import { Module } from '@nestjs/common';
import { CheckoutModule } from '../checkout/checkout.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { TicketsModule } from '../tickets/tickets.module.js';
import { BuyerController, StoreController } from './controllers/store.controller.js';
import { BuyerGuard } from './guards/buyer.guard.js';
import { StoreService } from './services/store.service.js';

@Module({
  imports: [InventoryModule, CheckoutModule, TicketsModule],
  controllers: [StoreController, BuyerController],
  providers: [StoreService, BuyerGuard],
  exports: [StoreService],
})
export class StoreModule {}
