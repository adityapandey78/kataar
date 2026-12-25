import { TELLING_DESCRIPTION } from '../constants/explore.ts';
import { LISTING_POINT, LISTING_POINTS, type ListingPoint } from '../constants/listing.ts';
import type { ListingFacts } from '../types/helpers.ts';
import { isOuting, levelOf } from './visit.ts';

/** Which points a listing has, and which are missing. A point that nobody can reach helps nobody, so each is asked only where it has an answer. */
export const listingCheck = (facts: ListingFacts): { point: ListingPoint; isDone: boolean }[] =>
  LISTING_POINTS.filter((point) => isAsked(point, isOuting(facts))).map((point) => ({
    point,
    isDone: isDone(point, facts),
  }));

const isAsked = (point: ListingPoint, ofOuting: boolean): boolean => {
  switch (point) {
    case LISTING_POINT.LANGUAGE:
      return !ofOuting;
    case LISTING_POINT.LEVEL:
    case LISTING_POINT.WEATHER:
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
    case LISTING_POINT.TYPE:
      return type !== null || suggestedType !== null;
    case LISTING_POINT.POSTER:
      return hasPoster;
    case LISTING_POINT.ABOUT:
      return aboutLength >= TELLING_DESCRIPTION;
    case LISTING_POINT.ADDRESS:
      return address !== null;
    case LISTING_POINT.END:
      return endIsSaid;
    case LISTING_POINT.AGE:
      return ageIsSaid;
    case LISTING_POINT.LANGUAGE:
      return languages.length > 0;
    case LISTING_POINT.LEVEL:
      return levelOf(facts) !== null;
    case LISTING_POINT.WEATHER:
      return weather !== null;
  }
};
