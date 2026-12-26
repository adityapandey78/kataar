import { MAX_EVENT_NAME } from '@kataar/shared';
import { wallClock } from '@/common/helpers/wall-clock';
import { TIMES_SHAPE } from '@/modules/shows/constants/form';
import { toEventForm, venueTimezone } from '@/modules/shows/helpers/event-form';
import { NO_TIMES } from '@/modules/shows/helpers/form-times';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { Setup, Venue } from '@/modules/shows/types/services';

/** Every day is to be chosen again, those of its batches too. */
export const copyEventForm = (setup: Setup, venue: Venue | null): EventForm => {
  const form = toEventForm(setup, venue);
  const batches = Object.fromEntries(
    Object.entries(form.batches).map(([sectionId, rows]) => [
      sectionId,
      rows.map((row) => ({ ...row, opensDate: null, endsDate: null })),
    ]),
  );
  return { ...form, batches, date: null, lastDay: null, opensDate: null, salesEndDate: null };
};

/**
 * The places that a date leaves for a pass, by section. Null when it leaves none somewhere: whoever has a pass comes on every date, so a place
 * is sold with one of the two. Seats are always sold by date, because an event sells all seats of a section or none.
 */
export const getPlacesLeftForPass = (
  setup: Setup,
  venue: Venue,
): EventForm['placeLimits'] | null => {
  const soldByDate = new Map(
    setup.sectionLimits.map(({ sectionId, places }) => [sectionId, places]),
  );
  const placesLeft = venue.sections.map(({ id, capacity }) => ({
    id,
    places: capacity - (soldByDate.get(id) ?? capacity),
  }));
  if (placesLeft.some(({ places }) => places === 0)) {
    return null;
  }
  return Object.fromEntries(placesLeft.map(({ id, places }) => [id, String(places)]));
};

export const createSeasonPassForm = (
  setup: Setup,
  venue: Venue | null,
  dates: Pick<Setup, 'startsAt' | 'endsAt'>[],
): EventForm => {
  const timezone = venueTimezone(venue);
  const dateForm = toEventForm(setup, venue);
  const [firstDate, lastDate] = [dates[0] ?? setup, dates.at(-1) ?? setup];
  const start = wallClock(firstDate.startsAt, timezone);
  const lastDay = wallClock(lastDate.startsAt, timezone).date;
  const hasSeveralDays = lastDay > start.date;
  return {
    ...dateForm,
    ...NO_TIMES,
    ...start,
    shape: hasSeveralDays ? TIMES_SHAPE.SEVERAL_DAYS : TIMES_SHAPE.ONE_DATE,
    lastDay: hasSeveralDays ? lastDay : null,
    endTime: lastDate.endsAt ? wallClock(lastDate.endsAt, timezone).time : null,
    name: `Season pass: ${setup.name}`.slice(0, MAX_EVENT_NAME),
    tickets: Object.fromEntries(
      Object.entries(dateForm.tickets).map(([id, { name }]) => [id, { name, price: '' }]),
    ),
    placeLimits: (venue && getPlacesLeftForPass(setup, venue)) ?? {},
    // Those of a date cost what a date costs
    batches: {},
    // The page of the dates shows it, and Explore shows those
    onExplore: false,
  };
};
