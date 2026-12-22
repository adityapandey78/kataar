import { Module } from '@nestjs/common';
import { EventInventoryController } from './event-inventory.controller.js';
import { HoldsController } from './holds.controller.js';
import { HoldsService } from './holds.service.js';
import { LiveSeats } from './live-seats.js';
import { InventoryService } from './inventory.service.js';

@Module({
  controllers: [EventInventoryController, HoldsController],
  providers: [InventoryService, HoldsService, LiveSeats],
  exports: [InventoryService, HoldsService, LiveSeats],
})
export class InventoryModule {}
