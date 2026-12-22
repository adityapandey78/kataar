import { Module } from '@nestjs/common';
import { EventInventoryController } from './controllers/event-inventory.controller.js';
import { HoldsController } from './controllers/holds.controller.js';
import { BookingsService } from './services/bookings.service.js';
import { HoldsService } from './services/holds.service.js';
import { InventoryService } from './services/inventory.service.js';
import { LiveSeats } from './services/live-seats.js';

@Module({
  controllers: [EventInventoryController, HoldsController],
  providers: [InventoryService, HoldsService, BookingsService, LiveSeats],
  exports: [InventoryService, HoldsService, BookingsService, LiveSeats],
})
export class InventoryModule {}
