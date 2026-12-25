import {
  and,
  arrayContains,
  eq,
  inArray,
  isNotNull,
  lte,
  notInArray,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { isListOfOutings, maxOrganizerPriceFor } from '@kataar/shared';
import { cheapestNow } from '@/common/db/on-sale-now.js';
import { events, organization, venues } from '@/common/db/schema/index.js';
import { searchTerms } from '@/modules/discover/domain/search-terms.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import {
  cityKey,
  hasWord,
  isInCity,
  isOnBetween,
  isOnExplore,
} from '@/modules/discover/helpers/on-explore.js';
import {
  hasLevel,
  hasOutingDetails,
  isForChildren,
  isInCategory,
  isInSetting,
} from '@/modules/discover/helpers/visits.js';
import type { SearchTerm } from '@/modules/discover/types/domain.js';
import type { SearchConditions } from '@/modules/discover/types/services.js';

/** For queries that join events with their venue and organization. What we picked and has sold out is no advice any more. */
export const toSearchConditions = (
  {
    q,
    category,
    type,
    city,
    from,
    to,
    maxPriceMinor,
    language,
    setting,
    forChildren,
    level,
    picked,
  }: DiscoverQueryDto,
  soldOutPicks: string[],
  now: Date,
): SearchConditions => ({
  always: and(
    isOnExplore(now),
    q === undefined ? undefined : isAbout(searchTerms(q)),
    picked && and(isNotNull(events.pickedAt), notInArray(events.id, soldOutPicks)),
  ),
  inPeriod: isOnBetween(toDate(from), toDate(to)),
  filters: {
    inCity: city === undefined ? undefined : isInCity(city),
    ofKind: and(
      category && isInCategory(category),
      type && eq(events.type, type),
      isListOfOutings({ category, type }) ? hasOutingDetails : undefined,
    ),
    inLanguage: language && arrayContains(events.languages, [language]),
    inSetting: setting && isInSetting(setting),
    forTheYoung: forChildren && isForChildren,
    ofLevel: level && hasLevel(level),
    // Organizers' prices are kept without the booking fee, and a buyer names the full price
    forPrice:
      maxPriceMinor === undefined
        ? undefined
        : lte(cheapestNow(now), maxOrganizerPriceFor(maxPriceMinor)),
  },
});

const toDate = (moment: string | undefined) =>
  moment === undefined ? undefined : new Date(moment);

export const matchesAll = ({ always, inPeriod, filters }: SearchConditions): SQL | undefined =>
  and(always, inPeriod, ...Object.values(filters));

/** Every term is found somewhere. */
const isAbout = (terms: SearchTerm[]): SQL | undefined =>
  terms.length > 0 ? and(...terms.map(isFound)) : sql`false`;

/** The comma keeps the end of one name and the start of the next from being one word group. */
const performersInOne = sql`array_to_string(${events.performerNames}, ', ')`;

const isFound = ({ text, places, types, categories }: SearchTerm): SQL | undefined =>
  or(
    ...[events.name, performersInOne, venues.name, venues.city, organization.name].map((column) =>
      hasWord(column, text),
    ),
    places.length > 0 ? inArray(cityKey, places) : undefined,
    types.length > 0 ? inArray(events.type, types) : undefined,
    categories.length > 0 ? inArray(events.category, categories) : undefined,
  );
