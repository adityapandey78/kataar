import { Module } from '@nestjs/common';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';
import {
  EventRoomController,
  RoomsController,
} from '@/modules/rooms/controllers/rooms.controller.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { ShieldModule } from '@/modules/shield/shield.module.js';
import { StoreModule } from '@/modules/store/store.module.js';

@Module({
  imports: [InventoryModule, ShieldModule, StoreModule],
  controllers: [RoomsController, EventRoomController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
