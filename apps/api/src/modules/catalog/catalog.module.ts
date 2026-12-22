import { Module } from '@nestjs/common';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';
import { EventsController } from '@/modules/catalog/controllers/events.controller.js';
import { VenuesController } from '@/modules/catalog/controllers/venues.controller.js';
import { EventsService } from '@/modules/catalog/services/events.service.js';
import { VenuesService } from '@/modules/catalog/services/venues.service.js';

@Module({
  imports: [InventoryModule],
  controllers: [VenuesController, EventsController],
  providers: [VenuesService, EventsService],
})
export class CatalogModule {}
