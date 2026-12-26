import {
  type AskedSetting,
  citySpellings,
  type EventCategory,
  EVENT_CATEGORY,
  HOUR_MS,
  isForChildren,
  isListOfOutings,
  isUnderOutdoors,
  NIGHT_ENDS_HOUR,
  PLACES_LEFT,
  SECOND_CATEGORY,
  type SearchTerm,
  searchTerms,
  SETTING,
  settingOf,
} from '@kataar/shared';
import type { DiscoverQuestion, Filters, ShownEvent } from '../types/explore.ts';

export const isInCategory = ({ card }: ShownEvent, category: EventCategory): boolean =>
  card.category === category || (card.type !== null && SECOND_CATEGORY[card.type] === category);

export const isInSetting = ({ details }: ShownEvent, asked: AskedSetting): boolean => {
  const setting = settingOf(details);
  return setting === asked || setting === SETTING.BOTH;
};

export const isInCity = ({ card }: ShownEvent, city: string): boolean =>
  card.venue.city !== null && citySpellings(city).includes(card.venue.city.toLowerCase());

/** Last night's party is still on when the day begins, and yet no part of it. */
export const isOnBetween = (
  { startsAt, details: { endsAt } }: ShownEvent,
  from: Date | null,
  to: Date | null,
): boolean => {
  const nightEndsAt = from && from.getTime() + NIGHT_ENDS_HOUR * HOUR_MS;
  const isAfter =
    nightEndsAt === null ||
    startsAt >= from! ||
    (endsAt !== null && Date.parse(endsAt) > nightEndsAt);
  return isAfter && (to === null || startsAt < to);
};

/** By how words begin: "art" is no part of a party. */
export const hasWord = (name: string | null, text: string): boolean =>
  name !== null &&
  new RegExp(String.raw`(?<![\p{L}\p{N}])${text}`, 'iu').test(name.replaceAll(/['’]/g, ''));

const isFound = (event: ShownEvent, { text, places, types, categories }: SearchTerm): boolean => {
  const { name, venue, store, type, category } = event.card;
  const performers = event.details.performers.map((performer) => performer.name);
  return (
    [name, venue.name, venue.city, store.name, ...performers].some((of) => hasWord(of, text)) ||
    places.includes(venue.city?.toLowerCase() ?? '') ||
    (type !== null && types.includes(type)) ||
    categories.includes(category)
  );
};

export const matchesAlways = ({
  q,
  isPicked,
}: DiscoverQuestion): ((event: ShownEvent) => boolean) => {
  const terms = q === null ? null : searchTerms(q);
  return (event) =>
    (terms === null || (terms.length > 0 && terms.every((term) => isFound(event, term)))) &&
    (!isPicked || (event.isPicked && event.card.left !== PLACES_LEFT.NONE));
};

/** Apart, because each choice is counted without its own. */
export const toFilters = (question: DiscoverQuestion): Filters => {
  const { city, category, type, language, setting, level, maxPriceMinor } = question;
  const isOfOutings = isListOfOutings({ category, type });
  return {
    inCity: (event) => city === null || isInCity(event, city),
    ofKind: (event) =>
      (category === null || isInCategory(event, category)) &&
      (type === null || event.card.type === type) &&
      (!isOfOutings || isUnderOutdoors(event.details)),
    inLanguage: ({ details }) => language === null || details.languages.includes(language),
    inSetting: (event) => setting === null || isInSetting(event, setting),
    forTheYoung: ({ details }) => !question.isForChildren || isForChildren(details),
    ofLevel: (event) =>
      level === null ||
      (event.details.level === level && isInCategory(event, EVENT_CATEGORY.OUTDOORS)),
    forPrice: ({ card }) => maxPriceMinor === null || card.cheapest.priceMinor <= maxPriceMinor,
  };
};
