import {
  ASKED_SETTINGS,
  type AskedSetting,
  categoryOfType,
  type EventType,
  isListOfOutings,
  type Language,
  SECOND_CATEGORY,
  TYPE_NAMES,
} from '@kataar/shared';
import { type Price, PRICES } from '@/modules/explore/constants/filters';
import { findListCategory, toMaxPriceMinor } from '@/modules/explore/helpers/filters';
import type { Counts, Filters } from '@/modules/explore/types/explore';

// A choice that would change nothing is not offered, unless it is chosen already.

/** Prices that would leave some of the events and not all. */
export const priceChoices = (counts: Counts | null, chosen: Price | null): Price[] => {
  const prices = counts?.prices;
  if (!prices) {
    return chosen ? [chosen] : [...PRICES];
  }
  return PRICES.filter((price) => {
    const maxMinor = toMaxPriceMinor(price);
    const splitsEvents = prices.lowestMinor <= maxMinor && prices.highestMinor > maxMinor;
    return price === chosen || splitsEvents;
  });
};

/** The one with the most events first. Nobody has to choose when everything is in the same language, and nobody chooses a trek by it. */
export const languageChoices = (counts: Counts | null, filters: Filters): Language[] => {
  if (isListOfOutings(filters)) {
    return [];
  }
  const chosen = filters.language;
  const languageCounts = counts?.languages ?? [];
  const isSameForAll = languageCounts.length === 1 && languageCounts[0]!.events === counts?.total;
  if (!chosen && isSameForAll) {
    return [];
  }
  const languages = languageCounts.map(({ language }) => language);
  return chosen && !languages.includes(chosen) ? [chosen, ...languages] : languages;
};

export const settingChoices = (
  counts: Counts | null,
  chosen: AskedSetting | null,
): AskedSetting[] => {
  const settingCounts = counts?.settings ?? [];
  if (!chosen && !settingCounts.some(({ events }) => isSomeButNotAll(events, counts))) {
    return [];
  }
  const settingsWithEvents = new Set(settingCounts.map(({ setting }) => setting));
  return ASKED_SETTINGS.filter((setting) => setting === chosen || settingsWithEvents.has(setting));
};

export const hasChildrenChoice = (counts: Counts | null, isChosen: boolean): boolean =>
  isChosen || isSomeButNotAll(counts?.forChildren ?? 0, counts);

const isSomeButNotAll = (eventCount: number, counts: Counts | null) =>
  counts !== null && eventCount > 0 && eventCount < counts.total;

/** Fewer would make a list too short to be worth a word. */
const MIN_EVENTS_OF_TYPE = 3;
const MIN_TYPES = 2;

export const typeChoices = (
  filters: Filters,
  counts: Counts | null,
): { type: EventType; label: string }[] => {
  const category = findListCategory(filters);
  const typeCounts = (counts?.types ?? []).filter(
    ({ type }) => categoryOfType(type) === category || SECOND_CATEGORY[type] === category,
  );
  const largeTypes = typeCounts.filter(({ events }) => events >= MIN_EVENTS_OF_TYPE);
  if (largeTypes.length < MIN_TYPES) {
    return [];
  }
  return typeCounts.map(({ type }) => ({ type, label: TYPE_NAMES[type].many }));
};
