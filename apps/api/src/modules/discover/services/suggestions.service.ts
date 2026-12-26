import { Inject, Injectable } from '@nestjs/common';
import {
  fitSuggestions,
  readTypedWords,
  suggestKinds,
  type Suggestions,
  type TypedWords,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import {
  findEventsNamed,
  findPerformersNamed,
  findStoresNamed,
} from '@/modules/discover/repositories/named.js';
import { OverviewService } from '@/modules/discover/services/overview.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';

@Injectable()
export class SuggestionsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly responseCache: ResponseCache,
    private readonly overview: OverviewService,
    private readonly storage: MediaStorage,
  ) {}

  /** A city that is typed counts before `chosenCity`. */
  async suggest(q: string, chosenCity: string | undefined): Promise<Suggestions> {
    const typed = readTypedWords(q, chosenCity);
    const { words, city } = typed;
    const named =
      words.length > 0
        ? await this.responseCache.getOrLoad({ suggest: words, city }, () => this.findByName(typed))
        : { events: [], performers: [], stores: [] };
    return fitSuggestions(suggestKinds(typed, await this.overview.loadGroups()), {
      ...named,
      events: named.events.map((event) => ({
        ...event,
        poster: this.storage.toPicture(event.poster),
      })),
    });
  }

  private findByName(typed: TypedWords) {
    const now = this.clock.now();
    return this.tenantDb.asPublic(async (tx) => ({
      events: await findEventsNamed(tx, typed, now),
      stores: await findStoresNamed(tx, typed.words, now),
      performers: await findPerformersNamed(tx, typed, now),
    }));
  }
}
