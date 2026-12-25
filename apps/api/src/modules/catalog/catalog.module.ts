import { Module } from '@nestjs/common';
import { EventsController } from '@/modules/catalog/controllers/events.controller.js';
import { VenuesController } from '@/modules/catalog/controllers/venues.controller.js';
import { BatchesService } from '@/modules/catalog/services/batches.service.js';
import { CancellationsService } from '@/modules/catalog/services/cancellations.service.js';
import { DetailsService } from '@/modules/catalog/services/details.service.js';
import { EventSalesService } from '@/modules/catalog/services/event-sales.service.js';
import { EventVideosService } from '@/modules/catalog/services/event-videos.service.js';
import { EventsService } from '@/modules/catalog/services/events.service.js';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { MovesService } from '@/modules/catalog/services/moves.service.js';
import { PeopleService } from '@/modules/catalog/services/people.service.js';
import { PostersService } from '@/modules/catalog/services/posters.service.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import { VenuesService } from '@/modules/catalog/services/venues.service.js';
import { CheckoutModule } from '@/modules/checkout/checkout.module.js';
import { GreetingsModule } from '@/modules/greetings/greetings.module.js';
import { InventoryModule } from '@/modules/inventory/inventory.module.js';
import { MediaModule } from '@/modules/media/media.module.js';
import { RoomsModule } from '@/modules/rooms/rooms.module.js';
import { TrustModule } from '@/modules/trust/trust.module.js';

@Module({
  imports: [
    InventoryModule,
    CheckoutModule,
    RoomsModule,
    MediaModule,
    GreetingsModule,
    TrustModule,
  ],
  controllers: [VenuesController, EventsController],
  providers: [
    VenuesService,
    SetupsService,
    PostersService,
    EventVideosService,
    PeopleService,
    EventsService,
    EventSalesService,
    BatchesService,
    DetailsService,
    CancellationsService,
    MovesService,
    ModerationService,
  ],
  exports: [ModerationService],
})
export class CatalogModule {}
