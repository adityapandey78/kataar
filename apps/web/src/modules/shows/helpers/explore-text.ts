import {
  EVENTS_FOR_SHELF,
  EVENTS_FOR_TOOLS,
  EXPLORE_STATE,
  type ExplorePlace,
  type ExploreState,
  type Json,
  LISTING_PART,
  type ListingPart,
  SHELF_MISS,
  SHELF_NAME,
  type ShelfName,
  TELLING_DESCRIPTION,
} from '@kataar/shared';
import { SHELF_TITLES } from '@/common/constants/shelf-titles';
import { formatCount, formatList } from '@/common/helpers/format';
import type { EventExploreStanding } from '@/modules/shows/types/helpers';

/** `city` is null when the venue names none. */
export const exploreStandingText = (
  { state, reason }: EventExploreStanding,
  categories: string[],
  city: string | null = null,
): { title: string; text: string } => {
  switch (state) {
    case EXPLORE_STATE.SHOWN:
      return {
        title: 'On Explore',
        text: shownPlacesText(categories, city),
      };
    case EXPLORE_STATE.WAITING:
      return {
        title: 'Not on Explore yet',
        text: 'We are checking your store, and you hear from us within a working day. Your link works.',
      };
    case EXPLORE_STATE.NOT_YET:
      return {
        title: 'Not on Explore yet',
        text: `${reason ?? ''} Answer our email once that is done, and we look again within a working day. Your link works.`.trim(),
      };
    case EXPLORE_STATE.OFF:
      return {
        title: 'Not on Explore, because you chose so',
        text: 'Only people with your link can see it.',
      };
    case EXPLORE_STATE.TAKEN_OFF:
      return {
        title: 'Off Explore for now',
        text: `${reason ?? ''} Your link and all tickets keep working. Do you see it differently? Answer our email and tell us why.`.trim(),
      };
  }
};

const shownPlacesText = (categories: string[], city: string | null): string => {
  if (categories.length === 0) {
    return `In the full list${city === null ? '' : ` and under ${city}`}, but under no category.`;
  }
  const places = city === null ? categories : [...categories, city];
  return `Buyers find it under ${formatList(places)}.`;
};

const nameShelf = (shelf: ShelfName): string =>
  shelf === SHELF_NAME.IN_LANGUAGE
    ? 'for events in the language of the place'
    : `"${SHELF_TITLES[shelf]}"`;

/** The longest one last. */
const LISTING_PART_NAMES: [ListingPart, string][] = [
  [LISTING_PART.POSTER, 'poster'],
  [LISTING_PART.ADDRESS, 'address'],
  [LISTING_PART.ABOUT, `description of at least ${TELLING_DESCRIPTION} characters`],
];

/** `firstDay` is null once it has begun. */
export const shelfText = ({ city, top }: Json<ExplorePlace>, firstDay: string | null): string => {
  if (top === null) {
    return `Not on ${nameShelf(SHELF_NAME.WEEKEND)}, because it ${firstDay === null ? 'has already begun' : `starts on ${firstDay}`}.`;
  }
  const { miss } = top;
  const shelf = nameShelf(top.shelf);
  if (miss === null) {
    return `On the shelf ${shelf}, on ${city === null ? 'Explore' : `the page of ${city}`}.`;
  }
  switch (miss.why) {
    case SHELF_MISS.FEW_EVENTS:
      return `Shelves show in a city from ${EVENTS_FOR_TOOLS} events. ${city ?? 'Its city'} has ${formatCount(miss.events)} at the moment.`;
    case SHELF_MISS.SHORT:
      return `${shelf} shows from ${EVENTS_FOR_SHELF} events, and there are not enough for it at the moment.`;
    case SHELF_MISS.SOLD_OUT:
      return `Not on ${shelf}, because it is sold out. It still stands in the full list.`;
    case SHELF_MISS.MISSING:
      return `Not on ${shelf}, because it has no ${missingPartsText(miss.parts)}.`;
    case SHELF_MISS.YOURS:
      return `Not on ${shelf}, because two of your events are there already: ${miss.events.map(({ name }) => name).join(' and ')}.`;
    case SHELF_MISS.FULL:
      // None starts earlier: the shelf is some seconds old, and this one is about to stand on it
      return miss.events === 0
        ? `Not on ${shelf} yet. That can take a minute.`
        : `Not on ${shelf}, because ${formatCount(miss.events)} events that start earlier fill it.`;
  }
};

const missingPartsText = (missing: ListingPart[]): string =>
  formatList(
    LISTING_PART_NAMES.filter(([part]) => missing.includes(part)).map(([, name]) => name),
    'disjunction',
  );

/** Null before the first ticket. */
export const exploreSalesText = (fromExplore: number, sold: number): string | null =>
  sold === 0
    ? null
    : `${formatCount(fromExplore)} of ${formatCount(sold)} tickets sold began on Explore.`;

/** What happens on Explore once it is on sale. Null: the event has just been typed, and whether we have checked the store is not known here. */
export const exploreAfterPublishText = (state: ExploreState | null): string => {
  switch (state) {
    case EXPLORE_STATE.SHOWN:
      return 'Explore shows it within a minute.';
    case EXPLORE_STATE.OFF:
    case EXPLORE_STATE.TAKEN_OFF:
      return 'Explore does not show it.';
    case EXPLORE_STATE.WAITING:
    case EXPLORE_STATE.NOT_YET:
      return 'It is on Explore once we have checked your store.';
    case null:
      return 'Explore shows it too, once we have checked your store. We do that a single time.';
  }
};
