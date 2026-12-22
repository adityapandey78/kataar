import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { EventsController } from './controllers/events.controller.js';
import { VenuesController } from './controllers/venues.controller.js';
import { EventsService } from './services/events.service.js';
import { VenuesService } from './services/venues.service.js';

@Module({
  imports: [InventoryModule],
  controllers: [VenuesController, EventsController],
  providers: [VenuesService, EventsService],
})
export class CatalogModule {}
