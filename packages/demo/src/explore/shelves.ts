import {
  AFFORDABLE_MINOR,
  cityNamed,
  ELSEWHERE,
  EVENT_CATEGORY,
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_TOOLS,
  fillShelves,
  indiaDay,
  isForChildren,
  type Json,
  LANGUAGE,
  type Language,
  PLACES_LEFT,
  SETTING,
  SHELF_NAME,
  type ShelfCandidate,
  type ShelfName,
  SHELVES_OF_SMALL_CITY,
  type Shelves,
  startDay,
  startOfIndiaDay,
  TELLING_DESCRIPTION,
  weekendOf,
} from '@kataar/shared';
import { shownEvents } from '../recording.ts';
import type { CardCandidate, ShownEvent } from '../types/explore.ts';
import type { Answer } from '../types/question.ts';
import { isInCategory, isInCity, isInSetting, isOnBetween } from './filters.ts';

/** As many as went on sale in a week when all of this was recorded. */
const NEW_EVENTS = 120;

const toCandidate = (event: ShownEvent, shelf: ShelfCandidate['shelf']): CardCandidate => {
  const { id, startsAt, card, details } = event;
  return {
    id,
    startsAt,
    card,
    shelf,
    seriesId: card.series?.id ?? null,
    orgId: event.storeSlug,
    venue: card.venue,
    hasPlaces: card.left !== PLACES_LEFT.NONE,
    // Without the pictures: none is in the recording, so the website draws a poster for every event
    isComplete:
      (details.description?.length ?? 0) >= TELLING_DESCRIPTION && details.venue.address !== null,
  };
};

/** The one that most events here name, after English and Hindi. */
const findLocalLanguage = (events: ShownEvent[]): Language | null => {
  const spoken = Map.groupBy(
    events
      .flatMap(({ details }) => details.languages)
      .filter((language) => language !== LANGUAGE.ENGLISH && language !== LANGUAGE.HINDI),
    (language) => language,
  );
  const [first] = [...spoken].toSorted(
    ([a, ofA], [b, ofB]) => ofB.length - ofA.length || a.localeCompare(b),
  );
  return first?.[0] ?? null;
};

/** The rules that `/explore/how` tells everybody. */
const fitsOf = (
  now: Date,
  language: Language | null,
): Record<ShelfName, (event: ShownEvent) => boolean> => {
  const weekend = weekendOf(indiaDay(now));
  const nextWeekend = weekendOf(indiaDay(startOfIndiaDay(weekend.at(-1)!, 1)));
  return {
    [SHELF_NAME.WEEKEND]: (event) => weekend.includes(startDay(event)),
    [SHELF_NAME.PICKED]: ({ isPicked }) => isPicked,
    [SHELF_NAME.AFFORDABLE]: ({ card }) => card.cheapest.priceMinor <= AFFORDABLE_MINOR,
    [SHELF_NAME.FOR_CHILDREN]: ({ details }) => isForChildren(details),
    [SHELF_NAME.NEXT_WEEKEND]: (event) => nextWeekend.includes(startDay(event)),
    [SHELF_NAME.FRESH]: ({ newness }) => newness < NEW_EVENTS,
    [SHELF_NAME.FESTIVALS]: (event) => isInCategory(event, EVENT_CATEGORY.FESTIVAL),
    [SHELF_NAME.OUTDOORS]: (event) => isInSetting(event, SETTING.OUTDOORS),
    [SHELF_NAME.IN_LANGUAGE]: ({ details }) =>
      language !== null && details.languages.includes(language),
  };
};

const listCandidates = (
  here: ShownEvent[],
  elsewhere: ShownEvent[],
  language: Language | null,
  now: Date,
): CardCandidate[] => {
  const isToCome = ({ startsAt }: ShownEvent) => startsAt > now;
  if (here.length < EVENTS_FOR_TOOLS) {
    return elsewhere.filter(isToCome).map((event) => toCandidate(event, ELSEWHERE));
  }
  return Object.entries(fitsOf(now, language)).flatMap(([name, fits]) => {
    const shelf = name as ShelfName;
    if (here.length < EVENTS_FOR_CHOICE && !SHELVES_OF_SMALL_CITY.includes(shelf)) {
      return [];
    }
    // Also what runs already: an exhibition is worth an evening until its last
    const mayRun = shelf === SHELF_NAME.PICKED;
    return here
      .filter((event) => (mayRun || isToCome(event)) && fits(event))
      .map((event) => toCandidate(event, shelf));
  });
};

export const shelves: Answer = ({ query, now }): Json<Shelves> => {
  const asked = query.get('city')?.trim() || null;
  const city = asked && (cityNamed(asked)?.name ?? asked);
  const events = shownEvents(now);
  const here = city === null ? events : events.filter((event) => isInCity(event, city));
  const elsewhere = city === null ? [] : events.filter((event) => !isInCity(event, city));
  const language =
    city !== null && here.length >= EVENTS_FOR_CHOICE ? findLocalLanguage(here) : null;

  const filled = fillShelves({
    total: here.length,
    isAllOfIndia: city === null,
    candidates: listCandidates(here, elsewhere, language, now),
  });
  const toCards = (candidates: CardCandidate[]) => candidates.map(({ card }) => card);
  const days = [...Map.groupBy(filled.weekend, startDay)];
  const weekend = weekendOf(indiaDay(now));
  const isAtWeekend = (event: ShownEvent) =>
    isOnBetween(event, startOfIndiaDay(weekend[0]!), startOfIndiaDay(weekend.at(-1)!, 1));
  return {
    weekend:
      days.length === 0
        ? null
        : {
            days: days.map(([day, ofDay]) => ({ day, events: toCards(ofDay) })),
            events: here.filter(isAtWeekend).length,
          },
    picked: toCards(filled.picked),
    affordable: toCards(filled.affordable),
    forChildren: toCards(filled.forChildren),
    nextWeekend: toCards(filled.nextWeekend),
    fresh: toCards(filled.fresh),
    festivals: toCards(filled.festivals),
    outdoors: toCards(filled.outdoors),
    inLanguage:
      language === null || filled.inLanguage.length === 0
        ? null
        : { language, events: toCards(filled.inLanguage) },
    elsewhere: toCards(filled.elsewhere),
    now: now.toISOString(),
  };
};
