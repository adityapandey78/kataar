import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { StoreModule } from '../store/store.module.js';
import { RealtimeController } from './controllers/realtime.controller.js';
import { LiveAvailability } from './services/live-availability.service.js';

@Module({ imports: [InventoryModule, StoreModule], controllers: [RealtimeController], providers: [LiveAvailability] })
export class RealtimeModule {}
