import type { Json, SeriesDates, StoreHome } from '@kataar/shared';
import { EVENT_STATUS } from '@kataar/shared';
import { MADE_UP } from '../constants/demo.ts';
import { seatId } from '../helpers/made-up-ids.ts';
import { found, foundIn } from '../helpers/refusal.ts';
import { asOfNow, findEvent, PLACES } from '../recording.ts';
import type { Answer } from '../types/question.ts';

export const storeHome: Answer = ({ params, now }): Json<StoreHome> => {
  const slug = params.store ?? '';
  const { name, events } = foundIn(PLACES.stores, slug);
  const cards = events.flatMap((id) => findEvent(id, now).card ?? []);
  return {
    name,
    slug,
    events: cards.filter(({ status }) => status !== EVENT_STATUS.CLOSED),
    now: now.toISOString(),
  };
};

export const eventDetails: Answer = ({ params, now }) => findEvent(params.id, now).details;

export const seatMap: Answer = ({ params, now }) => found(findEvent(params.id, now).seatMap);

export const seatsOfSection: Answer = ({ params, now }) => {
  const sections = findEvent(params.id, now).seatMap?.sections;
  const { rows } = found(sections?.find(({ id }) => id === params.section));
  const count = rows.reduce((sum, { seats }) => sum + seats, 0);
  const firstIndex = rows[0]?.firstIndex ?? 0;
  return {
    firstIndex,
    seatIds: Array.from({ length: count }, (_, nth) => seatId(MADE_UP.SEAT, firstIndex + nth)),
  };
};

export const seriesDates: Answer = ({ params, now }): Json<SeriesDates> => {
  const series = asOfNow(foundIn(PLACES.series, params.id), now);
  return {
    ...series,
    dates: series.dates.filter(({ startsAt }) => Date.parse(startsAt) > now.getTime()),
    now: now.toISOString(),
  };
};
