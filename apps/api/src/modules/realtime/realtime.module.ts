import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { StoreModule } from '../store/store.module.js';
import { LiveAvailability } from './live-availability.service.js';
import { RealtimeController } from './realtime.controller.js';

@Module({ imports: [InventoryModule, StoreModule], controllers: [RealtimeController], providers: [LiveAvailability] })
export class RealtimeModule {}
