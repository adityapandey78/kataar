import { Module } from '@nestjs/common';
import { EventInventoryController } from '@/modules/inventory/controllers/event-inventory.controller.js';
import {
  HoldsController,
  SoldHoldsController,
} from '@/modules/inventory/controllers/holds.controller.js';
import { Admissions } from '@/modules/inventory/services/admissions.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { HoldSpeed } from '@/modules/inventory/services/hold-speed.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { LiveSeats } from '@/modules/inventory/services/live-seats.js';
import { ShieldModule } from '@/modules/shield/shield.module.js';

@Module({
  imports: [ShieldModule],
  controllers: [EventInventoryController, HoldsController, SoldHoldsController],
  providers: [InventoryService, HoldsService, BookingsService, LiveSeats, Admissions, HoldSpeed],
  exports: [InventoryService, HoldsService, BookingsService, LiveSeats],
})
export class InventoryModule {}
