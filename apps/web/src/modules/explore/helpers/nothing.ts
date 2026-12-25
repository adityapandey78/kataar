import { categoryOfType, EVENT_CATEGORY, isListOfOutings, TYPE_NAMES } from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { todayIn, weekdayName } from '@/common/helpers/calendar';
import { plural } from '@/common/helpers/format';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { daysOf, NO_FILTERS } from '@/modules/explore/helpers/filters';
import { type Counts, type Filters, NAMED_DAY } from '@/modules/explore/types';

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
export const whyNothing = (
  filters: Filters,
  city: string | null,
  { cities }: Pick<Counts, 'cities'>,
  now: number,
): Nothing => {
  const { q, category, type, when, price, language, setting, forChildren, level, picked, sort } =
    filters;
  const inCity = city ? ` ${isListOfOutings(filters) ? 'near' : 'in'} ${city}` : '';
  const isFiner = Boolean(price || language || setting || forChildren || level || picked);
  const elsewhere = cities
    .filter(({ name }) => name !== city)
    .reduce((sum, { events }) => sum + events, 0);
  const everyCity: WayOut = { label: 'See every city', next: { ...filters, city: null } };
  const everything: WayOut = {
    label: `See everything${city ? ` in ${city}` : ''}`,
    next: { ...NO_FILTERS, city: filters.city, sort },
  };

  if (filters.city && !city) {
    return {
      title: 'We do not know this city yet',
      text: `"${filters.city}" may be spelled another way, or no event there is on Kataar.`,
      ways: [everyCity],
    };
  }
  if (q && filters.city && elsewhere > 0) {
    return {
      title: `Nothing for "${q}"${inCity}`,
      text: `But ${plural(elsewhere, 'event')} in other cities.`,
      ways: [{ ...everyCity, label: 'Look in every city' }],
    };
  }
  const kind = category ?? type;
  if (q && (kind || when || isFiner)) {
    return {
      title: `Nothing for "${q}" with these filters`,
      text: 'Tap one to take it away.',
      ways: [everything],
      pickOne: true,
    };
  }
  if (q) {
    return {
      title: `Nothing for "${q}"`,
      text: 'Check the spelling, or try one word less. An artist, an event, a venue or a city works too.',
      ways: [everything],
    };
  }
  if (!isFiner && category === EVENT_CATEGORY.FESTIVAL && (city || when)) {
    return {
      title: 'No festival here yet',
      text: 'New ones show here as soon as organizers put them on sale.',
      ways: [{ label: 'See all festivals', next: { ...NO_FILTERS, category } }],
    };
  }
  if (!isFiner && when && isListOfOutings(filters)) {
    return {
      title: `${quiet(when, now)}${inCity}`,
      text: 'Nothing is on sale for these days.',
      ways: [{ label: 'See the next ones', next: { ...filters, when: null } }],
    };
  }
  if (isFiner || (kind && when)) {
    return {
      title: 'Nothing with these filters',
      text: 'Tap one to take it away.',
      ways: [everything],
      pickOne: true,
    };
  }
  if (type) {
    const { many } = TYPE_NAMES[type];
    const all = categoryOfType(type);
    return {
      title: `Nothing under ${many}${inCity} right now`,
      text: 'The next ones show here as soon as they go on sale.',
      ways: [
        {
          label: `See all ${CATEGORIES[all].many}`,
          next: { ...filters, type: null, category: all },
        },
        ...(elsewhere > 0
          ? [{ label: `${many} in every city`, next: { ...filters, city: null } }]
          : []),
      ],
    };
  }
  if (category) {
    const { many } = CATEGORIES[category];
    return {
      title: `Nothing under ${many}${inCity} right now`,
      text: CATEGORY_TEXTS[category].none,
      ways: [
        everything,
        ...(elsewhere > 0
          ? [{ label: `${many} in every city`, next: { ...filters, city: null } }]
          : []),
      ],
    };
  }
  if (when) {
    return {
      title: `${quiet(when, now)}${inCity}`,
      text: 'Nothing is on sale for these days.',
      ways: [
        { label: 'See any day', next: { ...filters, when: null } },
        ...(elsewhere > 0 ? [everyCity] : []),
      ],
    };
  }
  if (city) {
    return {
      title: `Nothing on in ${city} right now`,
      text: `No event in ${city} is on sale on Kataar.`,
      ways: [everyCity],
    };
  }
  return {
    title: 'Nothing on sale right now',
    text: 'An empty stage. New events show up here as organizers add them.',
    ways: [],
  };
};

const quiet = (when: NonNullable<Filters['when']>, now: number): string => {
  switch (when) {
    case NAMED_DAY.TODAY:
      return `A quiet ${weekdayName(todayIn('Asia/Kolkata', now))}`;
    case NAMED_DAY.TOMORROW:
      return `A quiet ${weekdayName(daysOf(NAMED_DAY.TOMORROW, now).from)}`;
    case NAMED_DAY.WEEKEND:
      return 'Nothing this weekend';
    case NAMED_DAY.NEXT_WEEKEND:
      return 'Nothing next weekend';
    default:
      return 'Nothing on these days';
  }
};
