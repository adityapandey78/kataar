import { categoryOfType, TYPE_NAMES } from '@kataar/shared';
import { plural } from '@/common/helpers/format';
import { todayIn, weekdayName } from '@/common/helpers/calendar';
import { CATEGORIES } from '@/common/constants/categories';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { daysOf, NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Counts, Filters } from '@/modules/explore/types';

export interface WayOut {
  label: string;
  next: Filters;
}

export interface Nothing {
  title: string;
  text: string;
  ways: WayOut[];
  /** Several things stand in the way, and each can be taken off by itself. */
  pickOne?: true;
}

/** Why there is nothing, and what there is instead. `city` is the name we know for the chosen one. */
export function whyNothing(filters: Filters, city: string | null, { cities }: Pick<Counts, 'cities'>, now: number): Nothing {
  const { q, category, type, when, price, sort } = filters;
  const inCity = city ? ` in ${city}` : '';
  const elsewhere = cities.filter(({ name }) => name !== city).reduce((sum, { events }) => sum + events, 0);
  const everyCity: WayOut = { label: 'See every city', next: { ...filters, city: null } };
  const everything: WayOut = { label: `See everything${inCity}`, next: { ...NO_FILTERS, city: filters.city, sort } };

  if (filters.city && !city) return { title: 'We do not know this city yet', text: `"${filters.city}" may be spelled another way, or no event there is on Kataar.`, ways: [everyCity] };
  if (q && filters.city && elsewhere > 0) return { title: `Nothing for "${q}"${inCity}`, text: `But ${plural(elsewhere, 'event')} in other cities.`, ways: [{ ...everyCity, label: 'Look in every city' }] };
  const kind = category ?? type;
  if (q && (kind || when || price)) return { title: `Nothing for "${q}" with these filters`, text: 'Tap one to take it away.', ways: [everything], pickOne: true };
  if (q) return { title: `Nothing for "${q}"`, text: 'Check the spelling, or try one word less. The name of an event, a venue or a city works too.', ways: [everything] };
  if (price || (kind && when)) return { title: 'Nothing with these filters', text: 'Tap one to take it away.', ways: [everything], pickOne: true };
  if (type) {
    const { many } = TYPE_NAMES[type];
    const all = categoryOfType(type);
    return {
      title: `Nothing under ${many}${inCity} right now`,
      text: 'The next ones show here as soon as they go on sale.',
      ways: [{ label: `See all ${CATEGORIES[all].many}`, next: { ...filters, type: null, category: all } }, ...(elsewhere > 0 ? [{ label: `${many} in every city`, next: { ...filters, city: null } }] : [])],
    };
  }
  if (category) {
    const { many } = CATEGORIES[category];
    return { title: `Nothing under ${many}${inCity} right now`, text: CATEGORY_TEXTS[category].none, ways: [everything, ...(elsewhere > 0 ? [{ label: `${many} in every city`, next: { ...filters, city: null } }] : [])] };
  }
  if (when) return { title: `${quiet(when, now)}${inCity}`, text: 'Nothing is on sale for these days.', ways: [{ label: 'See any day', next: { ...filters, when: null } }, ...(elsewhere > 0 ? [everyCity] : [])] };
  if (city) return { title: `Nothing on in ${city} right now`, text: `No event in ${city} is on sale on Kataar.`, ways: [everyCity] };
  return { title: 'Nothing on sale right now', text: 'An empty stage. New events show up here as organizers add them.', ways: [] };
}

function quiet(when: NonNullable<Filters['when']>, now: number): string {
  switch (when) {
    case 'today':
      return `A quiet ${weekdayName(todayIn('Asia/Kolkata', now))}`;
    case 'tomorrow':
      return `A quiet ${weekdayName(daysOf('tomorrow', now).from)}`;
    case 'weekend':
      return 'Nothing this weekend';
    case 'next-weekend':
      return 'Nothing next weekend';
    default:
      return 'Nothing on these days';
  }
}
