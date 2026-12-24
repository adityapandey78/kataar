import { Controller, Get, Header, Query } from '@nestjs/common';
import type { Discovery, OnSaleOverview, Suggestions } from '@kataar/shared';
import { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import { SuggestionsQueryDto } from '@/modules/discover/dto/suggestions-query.dto.js';
import { DiscoverService } from '@/modules/discover/services/discover.service.js';
import { OverviewService } from '@/modules/discover/services/overview.service.js';
import { SuggestionsService } from '@/modules/discover/services/suggestions.service.js';

@Controller('v1/discover')
export class DiscoverController {
  constructor(
    private readonly discover: DiscoverService,
    private readonly suggestions: SuggestionsService,
    private readonly overview: OverviewService,
  ) {}

  @Get()
  find(@Query() query: DiscoverQueryDto): Promise<Discovery> {
    return this.discover.find(query);
  }

  /** While somebody types. */
  @Get('suggestions')
  suggest(@Query() { q, city }: SuggestionsQueryDto): Promise<Suggestions> {
    return this.suggestions.for(q, city);
  }

  /** For our sitemap. */
  @Get('overview')
  @Header('cache-control', 'public, max-age=300')
  all(): Promise<OnSaleOverview> {
    return this.overview.all();
  }
}
