import type { Json, WishedEvents, Wishes } from '@kataar/shared';
import { eventAtPlace, placeOf } from '../recording.ts';
import type { Answer } from '../types/question.ts';

export const myWishes: Answer = ({ visit, now }): Wishes => ({
  saved: visit.saved.flatMap((place) => eventAtPlace(place, now)?.id ?? []),
  waits: visit.waits.flatMap((place) => eventAtPlace(place, now)?.id ?? []),
});

export const wishedEvents: Answer = ({ visit, now }): Json<WishedEvents> => ({
  now: now.toISOString(),
  events: [...new Set([...visit.saved, ...visit.waits])].flatMap((place) => {
    const event = eventAtPlace(place, now);
    return event?.card
      ? {
          ...event.card,
          series: null,
          saved: visit.saved.includes(place),
          waits: visit.waits.includes(place),
          cancelled: event.details.cancelled,
        }
      : [];
  }),
});

/** Twice is the same as once. */
export const changeWish =
  (list: 'saved' | 'waits', isWished: boolean): Answer =>
  (question) => {
    const { visit, params, now } = question;
    const place = placeOf(params.id, now);
    const others = visit[list].filter((other) => other !== place);
    question.visit = { ...visit, [list]: isWished ? [...others, place] : others };
  };
