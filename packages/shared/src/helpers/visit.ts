import type { EventCategory } from '../constants/event.ts';
import { type EventType, SECOND_CATEGORY } from '../constants/event-types.ts';
import {
  CLASS_LEVELS,
  type Level,
  MADE_FOR_CHILDREN,
  OUTING_LEVELS,
  type OutingLevel,
  type Setting,
  USUALLY_INDOORS,
} from '../constants/visit.ts';
import type { Visit } from '../contracts/visit.ts';
import { categoryOfType } from './event-types.ts';

/** What decides which questions an event is asked. */
export interface EventKind {
  type: EventType | null;
  category: EventCategory;
}

/** What a visitor does at an event. It decides what the organizer is asked, and in which words buyers read it. */
export type VisitKind = 'watch' | 'take_part' | 'drop_in';

const standsIn = ({ type, category }: EventKind, place: EventCategory) =>
  category === place || (type !== null && SECOND_CATEGORY[type] === place);

/** People find it under Outdoor activities. */
export const isOuting = (event: EventKind): boolean => standsIn(event, 'outdoors');

export const visitKindOf = (event: EventKind): VisitKind => {
  if (isOuting(event) || event.category === 'workshop') {
    return 'take_part';
  }
  return standsIn(event, 'exhibition') ? 'drop_in' : 'watch';
};

/** The words there are for how hard it is. None: nobody asks. */
export const levelsOf = (event: EventKind): readonly Level[] => {
  if (isOuting(event)) {
    return OUTING_LEVELS;
  }
  return event.category === 'workshop' ? CLASS_LEVELS : [];
};

/** A word that was chosen for another type says nothing about this one. */
export const levelOf = (event: EventKind & Pick<Visit, 'level'>): Level | null =>
  levelsOf(event).find((level) => level === event.level) ?? null;

/** For cards: only an outing says it there. */
export const outingLevelOf = (event: EventKind & Pick<Visit, 'level'>): OutingLevel | null =>
  isOuting(event) ? (OUTING_LEVELS.find((level) => level === event.level) ?? null) : null;

/** Whoever goes along has to know whether they can, and what happens when it rains. Without both, an outing is on Explore and in its city, and not under Outdoor activities. */
export const isUnderOutdoors = (event: EventKind & Pick<Visit, 'level' | 'weather'>): boolean =>
  outingLevelOf(event) !== null && event.weather !== null;

/** This list has only outings that say so much. One of runs does not, although a run can stand under Outdoor activities too: people look there for a race. */
export const isListOfOutings = ({
  category,
  type,
}: {
  category?: EventCategory | null;
  type?: EventType | null;
}): boolean => (category ?? (type && categoryOfType(type))) === 'outdoors';

/** Null: nobody can tell. */
export const settingOf = ({
  setting,
  ...event
}: EventKind & Pick<Visit, 'setting'>): Setting | null => {
  if (setting) {
    return setting;
  }
  if (isOuting(event)) {
    return 'outdoors';
  }
  return USUALLY_INDOORS.includes(event.category) ? 'indoors' : null;
};

export const isForChildren = ({
  type,
  forChildren,
}: EventKind & Pick<Visit, 'forChildren'>): boolean =>
  forChildren ?? (type !== null && MADE_FOR_CHILDREN.includes(type));
