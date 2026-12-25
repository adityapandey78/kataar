import type { EventCategory } from '../constants/event.ts';
import type { EventType } from '../constants/event-types.ts';
import { TELLING_DESCRIPTION } from '../constants/explore.ts';
import type { Language } from '../constants/languages.ts';
import type { Visit } from '../contracts/visit.ts';
import { isOuting, levelOf } from './visit.ts';

/** What makes a listing whole, in the order an organizer is asked for it. */
export const LISTING_POINTS = [
  'type',
  'poster',
  'about',
  'address',
  'end',
  'age',
  'language',
  'level',
  'weather',
] as const;
export type ListingPoint = (typeof LISTING_POINTS)[number];

export interface ListingFacts extends Pick<Visit, 'level' | 'weather'> {
  type: EventType | null;
  category: EventCategory;
  suggestedType: string | null;
  hasPoster: boolean;
  /** Letters of its description. */
  aboutLength: number;
  address: string | null;
  /** It has an end that somebody has said, and no form has guessed. */
  endIsSaid: boolean;
  /** An age, or that all may come. */
  ageIsSaid: boolean;
  languages: Language[];
}

/** Which points a listing has, and which are missing. A point that nobody can reach helps nobody, so each is asked only where it has an answer. */
export const listingCheck = (facts: ListingFacts): { point: ListingPoint; isDone: boolean }[] =>
  LISTING_POINTS.filter((point) => isAsked(point, isOuting(facts))).map((point) => ({
    point,
    isDone: isDone(point, facts),
  }));

const isAsked = (point: ListingPoint, ofOuting: boolean): boolean => {
  switch (point) {
    case 'language':
      return !ofOuting;
    case 'level':
    case 'weather':
      return ofOuting;
    default:
      return true;
  }
};

const isDone = (point: ListingPoint, facts: ListingFacts): boolean => {
  const {
    type,
    suggestedType,
    hasPoster,
    aboutLength,
    address,
    endIsSaid,
    ageIsSaid,
    languages,
    weather,
  } = facts;
  switch (point) {
    case 'type':
      return type !== null || suggestedType !== null;
    case 'poster':
      return hasPoster;
    case 'about':
      return aboutLength >= TELLING_DESCRIPTION;
    case 'address':
      return address !== null;
    case 'end':
      return endIsSaid;
    case 'age':
      return ageIsSaid;
    case 'language':
      return languages.length > 0;
    case 'level':
      return levelOf(facts) !== null;
    case 'weather':
      return weather !== null;
  }
};
