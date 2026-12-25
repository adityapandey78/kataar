import { Module } from '@nestjs/common';
import { DiscoverModule } from '@/modules/discover/discover.module.js';
import { ShieldModule } from '@/modules/shield/shield.module.js';
import { StopWaitingController } from '@/modules/wishes/controllers/stop-waiting.controller.js';
import { WishesController } from '@/modules/wishes/controllers/wishes.controller.js';
import { SavedEventsService } from '@/modules/wishes/services/saved-events.service.js';
import { TicketWaitsService } from '@/modules/wishes/services/ticket-waits.service.js';
import { WishesService } from '@/modules/wishes/services/wishes.service.js';

/** What a person keeps for later: events they have saved, and sold out ones they wait for. */
@Module({
  imports: [DiscoverModule, ShieldModule],
  controllers: [StopWaitingController, WishesController],
  providers: [SavedEventsService, TicketWaitsService, WishesService],
})
export class WishesModule {}
