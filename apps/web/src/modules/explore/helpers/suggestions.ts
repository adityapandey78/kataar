import { TYPE_NAMES } from '@kataar/shared';
import { Music, Pin, People, Search } from '@/common/components/icons';
import { CATEGORIES } from '@/common/constants/categories';
import { formatDay, plural } from '@/common/helpers/format';
import type { SuggestionGroup } from '@/common/types/suggestion';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { exploreHref } from '@/modules/explore/helpers/address';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Filters, SuggestionsAnswer } from '@/modules/explore/types/explore';

/** We understood the word, and say so also when nothing of it is on. */
const howMany = (events: number) => (events > 0 ? plural(events, 'event') : 'Nothing on right now');

/**
 * What stands under the search box. A kind or a city starts a new list, without what was set before. To search for the words themselves is
 * always the last, and does not wait for an `answer`, which may be to the letters before.
 */
export const suggestionGroups = (
  typed: string,
  answer: SuggestionsAnswer,
  filters: Filters,
  chosen: string | null,
): SuggestionGroup[] => {
  const { kinds, cities, events, performers, stores } = answer.found;
  const city = answer.found.city ?? chosen;
  const groups: SuggestionGroup[] = [
    {
      title: answer.to ? 'Kinds of events' : 'Try',
      options: kinds.map(({ category, type, events: count }) => ({
        href: exploreHref({ ...NO_FILTERS, city, category: type ? null : category, type }),
        label: `${type ? TYPE_NAMES[type].many : CATEGORY_TEXTS[category].title}${city ? ` in ${city}` : ''}`,
        note: howMany(count),
        Icon: CATEGORIES[category].Icon,
      })),
    },
    {
      title: 'Cities',
      options: cities.map(({ name, events: count }) => ({
        href: exploreHref({ ...NO_FILTERS, city: name }),
        label: name,
        note: howMany(count),
        Icon: Pin,
      })),
    },
    {
      title: 'Events',
      options: events.map(({ id, name, poster, startsAt, venue, store }) => ({
        href: `/${store.slug}/events/${id}`,
        label: name,
        note: [formatDay(startsAt, venue.timezone), venue.city].filter(Boolean).join(', '),
        poster: { seed: id, picture: poster },
      })),
    },
    // They have no page of their own, so this looks for the name, in every city and among everything
    {
      title: 'Artists',
      options: performers.map(({ name, events: count }) => ({
        href: exploreHref({ ...NO_FILTERS, q: name }),
        label: name,
        note: howMany(count),
        Icon: Music,
      })),
    },
    {
      title: 'Organizers',
      options: stores.map(({ name, slug, events: count }) => ({
        href: `/${slug}`,
        label: name,
        note: howMany(count),
        Icon: People,
      })),
    },
    {
      title: 'Search',
      hideTitle: true,
      options: typed
        ? [
            {
              href: exploreHref({ ...filters, q: typed }),
              label: `Search for "${typed}"`,
              Icon: Search,
            },
          ]
        : [],
    },
  ];
  return groups.filter(({ options }) => options.length > 0);
};
