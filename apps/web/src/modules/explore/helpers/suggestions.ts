import { type Json, type Suggestions, TYPE_NAMES } from '@kataar/shared';
import { Music, Pin, People, Search } from '@/common/components/icons';
import { CATEGORIES } from '@/common/constants/categories';
import { formatDay } from '@/common/helpers/format';
import type { Suggestion, SuggestionGroup } from '@/common/types/suggestion';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { exploreHref } from '@/modules/explore/helpers/address';
import { eventCountText } from '@/modules/explore/helpers/choices';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Filters, SuggestionsAnswer } from '@/modules/explore/types/explore';

/**
 * What stands under the search box. A kind or a city starts a new list, without what was set before. To search for the words themselves is
 * always the last, and does not wait for an `answer`, which may be to the letters before.
 */
export const suggestionGroups = (
  typed: string,
  answer: SuggestionsAnswer,
  filters: Filters,
  chosenCity: string | null,
): SuggestionGroup[] => {
  const { kinds, cities, events, performers, stores } = answer.suggestions;
  const city = answer.suggestions.city ?? chosenCity;
  const groups: SuggestionGroup[] = [
    { title: answer.query ? 'Kinds of events' : 'Try', options: kindOptions(kinds, city) },
    { title: 'Cities', options: cityOptions(cities) },
    { title: 'Events', options: eventOptions(events) },
    { title: 'Artists', options: performerOptions(performers) },
    { title: 'Organizers', options: organizerOptions(stores) },
    { title: 'Search', hideTitle: true, options: searchOptions(typed, filters) },
  ];
  return groups.filter(({ options }) => options.length > 0);
};

const kindOptions = (kinds: Json<Suggestions>['kinds'], city: string | null): Suggestion[] =>
  kinds.map(({ category, type, events }) => {
    const kindName = type ? TYPE_NAMES[type].many : CATEGORY_TEXTS[category].title;
    return {
      href: exploreHref({ ...NO_FILTERS, city, category: type ? null : category, type }),
      label: city ? `${kindName} in ${city}` : kindName,
      note: eventCountText(events),
      Icon: CATEGORIES[category].Icon,
    };
  });

const cityOptions = (cities: Json<Suggestions>['cities']): Suggestion[] =>
  cities.map(({ name, events }) => ({
    href: exploreHref({ ...NO_FILTERS, city: name }),
    label: name,
    note: eventCountText(events),
    Icon: Pin,
  }));

const eventOptions = (events: Json<Suggestions>['events']): Suggestion[] =>
  events.map(({ id, name, poster, startsAt, venue, store }) => ({
    href: `/${store.slug}/events/${id}`,
    label: name,
    note: [formatDay(startsAt, venue.timezone), venue.city].filter(Boolean).join(', '),
    poster: { seed: id, picture: poster },
  }));

const performerOptions = (performers: Json<Suggestions>['performers']): Suggestion[] =>
  performers.map(({ name, events }) => ({
    href: exploreHref({ ...NO_FILTERS, q: name }),
    label: name,
    note: eventCountText(events),
    Icon: Music,
  }));

const organizerOptions = (stores: Json<Suggestions>['stores']): Suggestion[] =>
  stores.map(({ name, slug, events }) => ({
    href: `/${slug}`,
    label: name,
    note: eventCountText(events),
    Icon: People,
  }));

const searchOptions = (typed: string, filters: Filters): Suggestion[] => {
  if (!typed) {
    return [];
  }
  return [
    {
      href: exploreHref({ ...filters, q: typed }),
      label: `Search for "${typed}"`,
      Icon: Search,
    },
  ];
};
