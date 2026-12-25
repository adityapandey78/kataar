import { EVENT_STATUS, type Json, type ShowDates } from '@kataar/shared';

export type Dates = Json<ShowDates>;

/** What a change of one date can be made for as well. A pass goes alone, because a change for all dates is no change of the pass. */
export const comingDates = ({ isPass }: { isPass: boolean }, { shows, now }: Dates) =>
  isPass ? [] : shows.filter((show) => !show.isPass && Date.parse(show.startsAt) > Date.parse(now));

/** How many go on sale together with this draft, itself included. */
export const comingDrafts = (event: { id: string; isPass: boolean }, dates: Dates): number =>
  new Set([
    event.id,
    ...comingDates(event, dates).flatMap(({ id, status }) =>
      status === EVENT_STATUS.DRAFT ? [id] : [],
    ),
  ]).size;
