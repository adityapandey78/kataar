import { Module } from '@nestjs/common';
import { DiscoverController } from '@/modules/discover/controllers/discover.controller.js';
import { DiscoverService } from '@/modules/discover/services/discover.service.js';
import { KeptAnswersService } from '@/modules/discover/services/kept-answers.service.js';
import { OverviewService } from '@/modules/discover/services/overview.service.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { ShelvesService } from '@/modules/discover/services/shelves.service.js';
import { SuggestionsService } from '@/modules/discover/services/suggestions.service.js';

/** What is on sale in every store, for someone who does not know which one yet. */
@Module({ controllers: [DiscoverController], providers: [DiscoverService, KeptAnswersService, OverviewService, PlacesLeftService, ShelvesService, SuggestionsService], exports: [PlacesLeftService] })
export class DiscoverModule {}
