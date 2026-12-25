import type { EventCategory } from '../constants/event.ts';
import { type EventType, SECOND_CATEGORY } from '../constants/event-types.ts';
import { TELLING_DESCRIPTION } from '../constants/explore.ts';
import type { Language } from '../constants/languages.ts';

/** What makes a listing whole, in the order an organizer is asked for it. */
export const LISTING_POINTS = ['type', 'poster', 'about', 'address', 'end', 'age', 'language'] as const;
export type ListingPoint = (typeof LISTING_POINTS)[number];

export interface ListingFacts {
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

/** Which points a listing has, and which are missing. A trek is not asked for its language: a point that nobody can reach helps nobody. */
export function listingCheck(facts: ListingFacts): { point: ListingPoint; isDone: boolean }[] {
  const { type, category } = facts;
  const isOuting = category === 'outdoors' || (type !== null && SECOND_CATEGORY[type] === 'outdoors');
  return LISTING_POINTS.filter((point) => point !== 'language' || !isOuting).map((point) => ({ point, isDone: isDone(point, facts) }));
}

function isDone(point: ListingPoint, { type, suggestedType, hasPoster, aboutLength, address, endIsSaid, ageIsSaid, languages }: ListingFacts): boolean {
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
  }
}
