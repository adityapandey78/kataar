import {
  citiesStarting,
  cityNamed,
  EVENT_CATEGORIES,
  EVENT_CATEGORY,
  type EventCategory,
} from '@kataar/shared';
import { Whole } from '@/common/components/icons';
import { CATEGORIES } from '@/common/constants/categories';
import { plural } from '@/common/helpers/format';
import type { Option } from '@/common/types/helpers';
import type { Counts, Filters } from '@/modules/explore/types/explore';

/** Of no category, and of no city. */
export const ANY = '';
const NOTHING = 'Nothing on right now';

/** Those with events, the fullest first, and the chosen one. "Other" is where we put what fits nowhere, and nobody looks for that. */
export const categoryChoices = (counts: Counts | null, chosen: EventCategory | null): Option[] => {
  const events = new Map(counts?.categories.map((count) => [count.category, count.events]));
  const shown = counts ? [...events.keys()] : EVENT_CATEGORIES;
  const listed = chosen && !shown.includes(chosen) ? [chosen, ...shown] : shown;
  return [
    { value: ANY, label: 'All events', Icon: Whole },
    ...listed
      .filter((category) => category !== EVENT_CATEGORY.OTHER || chosen === EVENT_CATEGORY.OTHER)
      .map((category) => ({
        value: category,
        label: CATEGORIES[category].many,
        Icon: CATEGORIES[category].Icon,
        note: counts ? eventsOf(events.get(category)) : undefined,
      })),
  ];
};

/** The same for the row under the search, always in our order, so that nothing moves under a finger. */
export const categoryRow = (counts: Counts | null, chosen: EventCategory | null): Option[] => {
  const [all, ...kinds] = categoryChoices(counts, chosen);
  if (kinds.length === 0) {
    return [];
  }
  const place = ({ value }: Option) => EVENT_CATEGORIES.indexOf(value as EventCategory);
  return [all!, ...kinds.toSorted((a, b) => place(a) - place(b))];
};

/** The list of this choice. A type is of another category, so it goes. So does what is asked of outings alone, or never of them. */
export const ofCategory = (filters: Filters, choice: string): Filters => ({
  ...filters,
  type: null,
  category: (choice || null) as EventCategory | null,
  ...(choice === EVENT_CATEGORY.OUTDOORS ? { language: null } : { level: null }),
});

const eventsOf = (events: number | undefined) => (events ? plural(events, 'event') : NOTHING);

/** What stays in reach without scrolling for long. Whoever wants another one types its name. */
const MOST_FOUND = 12;

/** Without a word: where something is on, the fullest first. With one: every city that is called something like it, also by a suburb or its state. */
export const cityChoices = (counts: Counts | null, typed: string): Option[] => {
  const withEvents = counts?.cities ?? [];
  const wanted = typed.trim().toLowerCase();
  if (!wanted) {
    return [
      { value: ANY, label: 'Across India' },
      ...withEvents.map(({ name, events }) => ({
        value: name,
        label: name,
        note: eventsOf(events),
      })),
    ];
  }

  const events = new Map(withEvents.map((city) => [city.name, city.events]));
  const known = citiesStarting(typed).map(({ name, names }) => ({
    name,
    by: names.find((other) => other.toLowerCase().startsWith(wanted)),
  }));
  const others = withEvents
    .filter(({ name }) => !cityNamed(name) && name.toLowerCase().startsWith(wanted))
    .map(({ name }) => ({ name, by: name }));
  return [...known, ...others]
    .toSorted((a, b) => (events.get(b.name) ?? 0) - (events.get(a.name) ?? 0))
    .slice(0, MOST_FOUND)
    .map(({ name, by }) => ({
      value: name,
      label: by && by !== name ? `${name} (${by})` : name,
      note: eventsOf(events.get(name)),
    }));
};
