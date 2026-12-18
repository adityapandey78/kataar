import { Module } from '@nestjs/common';
import { EventInventoryController } from './event-inventory.controller.js';
import { HoldsController } from './holds.controller.js';
import { HoldsService } from './holds.service.js';
import { InventoryService } from './inventory.service.js';

@Module({
  controllers: [EventInventoryController, HoldsController],
  providers: [InventoryService, HoldsService],
  exports: [InventoryService, HoldsService],
})
export class InventoryModule {}
