import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { VenuesController } from './venues.controller.js';
import { VenuesService } from './venues.service.js';

@Module({
  imports: [InventoryModule],
  controllers: [VenuesController, EventsController],
  providers: [VenuesService, EventsService],
})
export class CatalogModule {}
