import { Module } from '@nestjs/common';
import { CheckoutModule } from '@/modules/checkout/checkout.module.js';
import { DiscoverModule } from '@/modules/discover/discover.module.js';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';
import { BuyerController, StoreController } from '@/modules/store/controllers/store.controller.js';
import { BuyerGuard } from '@/modules/store/guards/buyer.guard.js';
import { StoreService } from '@/modules/store/services/store.service.js';
import { TicketsModule } from '@/modules/tickets/tickets.module.js';
import { TrustModule } from '@/modules/trust/trust.module.js';

@Module({
  imports: [InventoryModule, CheckoutModule, TicketsModule, DiscoverModule, TrustModule],
  controllers: [StoreController, BuyerController],
  providers: [StoreService, BuyerGuard],
  exports: [StoreService],
})
export class StoreModule {}
