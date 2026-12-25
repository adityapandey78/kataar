import {
  EVENTS_FOR_SHELF,
  EVENTS_FOR_TOOLS,
  type ExplorePlace,
  type ExploreState,
  type ExploreStanding,
  type Json,
  type ListingPart,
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
    case 'shown':
      return {
        title: 'On Explore',
        text:
          places.length === 0
            ? `In the full list${city === null ? '' : ` and under ${city}`}, but under no category.`
            : `Buyers find it under ${new Intl.ListFormat('en-GB').format([...places, ...(city === null ? [] : [city])])}.`,
      };
    case 'waiting':
      return {
        title: 'Not on Explore yet',
        text: 'We are checking your store, and you hear from us within a working day. Your link works.',
      };
    case 'not_yet':
      return {
        title: 'Not on Explore yet',
        text: `${reason ?? ''} Answer our email once that is done, and we look again within a working day. Your link works.`.trim(),
      };
    case 'off':
      return {
        title: 'Not on Explore, because you chose so',
        text: 'Only people with your link can see it.',
      };
    case 'taken_off':
      return {
        title: 'Off Explore for now',
        text: `${reason ?? ''} Your link and all tickets keep working. Do you see it differently? Answer our email and tell us why.`.trim(),
      };
  }
};

const SHELVES: Readonly<Record<ShelfName, string>> = {
  weekend: '"This weekend"',
  picked: '"Picked by Kataar"',
  fresh: '"New this week"',
};
/** The longest one last. */
const PARTS: [ListingPart, string][] = [
  ['poster', 'poster'],
  ['address', 'address'],
  ['about', `description of at least ${TELLING_DESCRIPTION} characters`],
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
    case 'few_events':
      return `Shelves show in a city from ${EVENTS_FOR_TOOLS} events. ${city ?? 'Its city'} has ${formatCount(miss.events)} at the moment.`;
    case 'short':
      return `${name} shows from ${EVENTS_FOR_SHELF} events, and there are not enough for it at the moment.`;
    case 'sold_out':
      return `Not on ${name}, because it is sold out. It still stands in the full list.`;
    case 'missing':
      return `Not on ${name}, because it has no ${new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(PARTS.filter(([part]) => miss.parts.includes(part)).map(([, name]) => name))}.`;
    case 'yours':
      return `Not on ${name}, because two of your events are there already: ${miss.events.map((event) => event.name).join(' and ')}.`;
    case 'full':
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
    case 'shown':
      return 'Explore shows it within a minute.';
    case 'off':
    case 'taken_off':
      return 'Explore does not show it.';
    case 'waiting':
    case 'not_yet':
      return 'It is on Explore once we have checked your store.';
    case null:
      return 'Explore shows it too, once we have checked your store. We do that a single time.';
  }
};
