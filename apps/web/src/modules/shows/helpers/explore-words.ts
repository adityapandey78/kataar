import {
  EVENTS_FOR_SHELF,
  EVENTS_FOR_TOOLS,
  EXPLORE_STATE,
  type ExplorePlace,
  type ExploreStanding,
  type ExploreState,
  type Json,
  LISTING_PART,
  type ListingPart,
  SHELF_MISS,
  SHELF_NAME,
  type ShelfName,
  TELLING_DESCRIPTION,
} from '@kataar/shared';
import { formatCount } from '@/common/helpers/format';

type Standing = Json<ExploreStanding>;

/** Where an event on sale stands with Explore, and what its organizer can do about it. `places`: the categories people find it under. `city`: null when its venue names none. */
export const exploreWords = (
  { state, reason }: Standing,
  places: string[],
  city: string | null = null,
): { title: string; text: string } => {
  switch (state) {
    case EXPLORE_STATE.SHOWN:
      return {
        title: 'On Explore',
        text:
          places.length === 0
            ? `In the full list${city === null ? '' : ` and under ${city}`}, but under no category.`
            : `Buyers find it under ${new Intl.ListFormat('en-GB').format([...places, ...(city === null ? [] : [city])])}.`,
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

const SHELVES: Readonly<Record<ShelfName, string>> = {
  [SHELF_NAME.WEEKEND]: '"This weekend"',
  [SHELF_NAME.PICKED]: '"Picked by Kataar"',
  [SHELF_NAME.FRESH]: '"New this week"',
};
/** The longest one last. */
const PARTS: [ListingPart, string][] = [
  [LISTING_PART.POSTER, 'poster'],
  [LISTING_PART.ADDRESS, 'address'],
  [LISTING_PART.ABOUT, `description of at least ${TELLING_DESCRIPTION} characters`],
];

/** Whether it stands at the top of its city's page, and what keeps it from there. `starts` is its first day, and null once it has begun. */
export const shelfWords = ({ city, top }: Json<ExplorePlace>, starts: string | null): string => {
  if (top === null) {
    return `Not on ${SHELVES.weekend}, because it ${starts === null ? 'has already begun' : `starts on ${starts}`}.`;
  }
  const { shelf, miss } = top;
  const name = SHELVES[shelf];
  if (miss === null) {
    return `On the shelf ${name}, at the top of ${city ?? 'Explore'}.`;
  }
  switch (miss.why) {
    case SHELF_MISS.FEW_EVENTS:
      return `Shelves show in a city from ${EVENTS_FOR_TOOLS} events. ${city ?? 'Its city'} has ${formatCount(miss.events)} at the moment.`;
    case SHELF_MISS.SHORT:
      return `${name} shows from ${EVENTS_FOR_SHELF} events, and there are not enough for it at the moment.`;
    case SHELF_MISS.SOLD_OUT:
      return `Not on ${name}, because it is sold out. It still stands in the full list.`;
    case SHELF_MISS.MISSING:
      return `Not on ${name}, because it has no ${new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(PARTS.filter(([part]) => miss.parts.includes(part)).map(([, name]) => name))}.`;
    case SHELF_MISS.YOURS:
      return `Not on ${name}, because two of your events are there already: ${miss.events.map((event) => event.name).join(' and ')}.`;
    case SHELF_MISS.FULL:
      // None starts earlier: the shelf is some seconds old, and this one is about to stand on it
      if (miss.events === 0) {
        return `Not on ${name} yet. That can take a minute.`;
      }
      return `Not on ${name}, because ${formatCount(miss.events)} events that start earlier fill it.`;
  }
};

/** What Explore has done for an event. Null before the first ticket. */
export const fromExploreWords = (tickets: number, sold: number): string | null =>
  sold === 0
    ? null
    : `${formatCount(tickets)} of ${formatCount(sold)} tickets sold began on Explore.`;

/** What happens on Explore once it is on sale. Null: the event has just been typed, and whether we have checked the store is not known here. */
export const exploreOnSale = (state: ExploreState | null): string => {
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
