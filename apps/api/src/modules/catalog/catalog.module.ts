import { Module } from '@nestjs/common';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';
import { MediaModule } from '@/modules/media/media.module.js';
import { RoomsModule } from '@/modules/rooms/rooms.module.js';
import { TrustModule } from '@/modules/trust/trust.module.js';
import { EventsController } from '@/modules/catalog/controllers/events.controller.js';
import { VenuesController } from '@/modules/catalog/controllers/venues.controller.js';
import { EventsService } from '@/modules/catalog/services/events.service.js';
import { RulingsService } from '@/modules/catalog/services/rulings.service.js';
import { VenuesService } from '@/modules/catalog/services/venues.service.js';

@Module({
  imports: [InventoryModule, RoomsModule, MediaModule, TrustModule],
  controllers: [VenuesController, EventsController],
  providers: [VenuesService, EventsService, RulingsService],
  exports: [RulingsService],
})
export class CatalogModule {}
