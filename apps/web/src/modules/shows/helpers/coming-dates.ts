import { EVENT_STATUS } from '@kataar/shared';
import type { SeriesDates } from '@/modules/shows/types/helpers';

/** A pass goes alone, because a change for all dates is no change of the pass. */
export const findComingDates = ({ isPass }: { isPass: boolean }, { shows, now }: SeriesDates) =>
  isPass ? [] : shows.filter((show) => !show.isPass && Date.parse(show.startsAt) > Date.parse(now));

/** This draft included. */
export const countComingDrafts = (
  event: { id: string; isPass: boolean },
  dates: SeriesDates,
): number =>
  new Set([
    event.id,
    ...findComingDates(event, dates).flatMap(({ id, status }) =>
      status === EVENT_STATUS.DRAFT ? [id] : [],
    ),
  ]).size;
