import { Module } from '@nestjs/common';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';
import { StoreModule } from '@/modules/store/store.module.js';
import { RealtimeController } from '@/modules/realtime/controllers/realtime.controller.js';
import { LiveAvailability } from '@/modules/realtime/services/live-availability.service.js';

@Module({
  imports: [InventoryModule, StoreModule],
  controllers: [RealtimeController],
  providers: [LiveAvailability],
})
export class RealtimeModule {}
