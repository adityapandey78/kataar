import { Module } from '@nestjs/common';
import { DiscoverController } from '@/modules/discover/controllers/discover.controller.js';
import { ChosenDatesService } from '@/modules/discover/services/chosen-dates.service.js';
import { DiscoverService } from '@/modules/discover/services/discover.service.js';
import { FiguresService } from '@/modules/discover/services/figures.service.js';
import { OverviewService } from '@/modules/discover/services/overview.service.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import { SearchTally } from '@/modules/discover/services/search-tally.js';
import { ShelvesService } from '@/modules/discover/services/shelves.service.js';
import { StandingService } from '@/modules/discover/services/standing.service.js';
import { SuggestionsService } from '@/modules/discover/services/suggestions.service.js';

/** What is on sale in every store, for someone who does not know which one yet. */
@Module({
  controllers: [DiscoverController],
  providers: [
    ChosenDatesService,
    DiscoverService,
    FiguresService,
    ResponseCache,
    OverviewService,
    PlacesLeftService,
    SearchTally,
    ShelvesService,
    StandingService,
    SuggestionsService,
  ],
  exports: [FiguresService, ResponseCache, PlacesLeftService, StandingService],
})
export class DiscoverModule {}
