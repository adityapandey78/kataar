import { Inject, Injectable } from '@nestjs/common';
import { cityNamed, type OnSaleGroup, type Suggestions } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import { significantWords } from '@/modules/discover/domain/search-terms.js';
import {
  citySpellings,
  countKinds,
  findCities,
  findMeantKinds,
  rankKinds,
} from '@/modules/discover/domain/suggestions.js';
import {
  findEventsNamed,
  findPerformersNamed,
  findStoresNamed,
} from '@/modules/discover/repositories/named.js';
import { OverviewService } from '@/modules/discover/services/overview.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import type { TypedWords } from '@/modules/discover/types/repositories.js';

/** More than this nobody reads while typing, and a phone has no room for it. */
const MAX_SUGGESTIONS = 9;

/** What somebody may mean who is still typing: a kind of event, a city, an event, somebody on stage or an organizer. */
@Injectable()
export class SuggestionsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly responseCache: ResponseCache,
    private readonly overview: OverviewService,
    private readonly storage: MediaStorage,
  ) {}

  /** `chosenCity`: the one that the page is about. One that is typed counts before it. */
  async suggest(q: string, chosenCity: string | undefined): Promise<Suggestions> {
    const typed = readTypedWords(q, chosenCity);
    const { words, otherWords, city } = typed;
    const groups = await this.overview.loadGroups();
    const groupsInCity = city === undefined ? groups : selectGroupsIn(groups, city);
    const kinds = countKinds(
      groupsInCity,
      words.length > 0 ? findMeantKinds(otherWords) : rankKinds(groupsInCity),
    );
    const cities = findCities(words, groups);
    const named =
      words.length > 0
        ? await this.responseCache.getOrLoad({ suggest: words, city }, () => this.findByName(typed))
        : { events: [], performers: [], stores: [] };

    // The last ones give way when there is too much
    const roomForPerformers = MAX_SUGGESTIONS - kinds.length - cities.length - named.events.length;
    const performers = named.performers.slice(0, roomForPerformers);
    const stores = named.stores.slice(0, roomForPerformers - performers.length);
    return {
      city: city === undefined ? null : (cityNamed(city)?.name ?? null),
      kinds,
      cities,
      events: named.events.map((event) => ({
        ...event,
        poster: this.storage.toPicture(event.poster),
      })),
      performers,
      stores,
    };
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

const readTypedWords = (q: string, chosenCity: string | undefined): TypedWords => {
  const words = significantWords(q);
  const typedCity = words.find((word) => cityNamed(word));
  return {
    words,
    typedCity,
    otherWords: words.filter((word) => word !== typedCity),
    city: typedCity ?? chosenCity,
  };
};

const selectGroupsIn = (groups: OnSaleGroup[], city: string): OnSaleGroup[] => {
  const spellings = citySpellings(city);
  return groups.filter((group) => group.city && spellings.includes(group.city.toLowerCase()));
};
