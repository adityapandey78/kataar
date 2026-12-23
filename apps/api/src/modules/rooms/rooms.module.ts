import { Module } from '@nestjs/common';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';
import { RoomsController } from '@/modules/rooms/controllers/rooms.controller.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { StoreModule } from '@/modules/store/store.module.js';

@Module({ imports: [InventoryModule, StoreModule], controllers: [RoomsController], providers: [RoomsService] })
export class RoomsModule {}
