import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { wallClock } from '@/common/helpers/wall-clock';
import { toBatchRows } from '@/modules/shows/helpers/batch-form';
import { NO_TIMES, toTimesForm } from '@/modules/shows/helpers/form-times';
import { NO_PEOPLE, toPeopleForm } from '@/modules/shows/helpers/people-form';
import { minorToPrice } from '@/modules/shows/helpers/price';
import { toRulesForm } from '@/modules/shows/helpers/rules-form';
import { toTypeForm } from '@/modules/shows/helpers/type-form';
import { EMPTY_VISIT, toVisitForm } from '@/modules/shows/helpers/visit-form';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { Setup, Venue } from '@/modules/shows/types/services';

export const EMPTY_EVENT: EventForm = {
  ...NO_TIMES,
  minAge: '',
  allAges: false,
  languages: [],
  terms: '',
  name: '',
  type: '',
  ownType: '',
  poster: null,
  video: null,
  videoWords: '',
  about: '',
  people: NO_PEOPLE,
  visit: EMPTY_VISIT,
  venueId: null,
  free: false,
  tickets: {},
  placeLimits: {},
  batches: {},
  maxTickets: 10,
  limitPerPerson: true,
  maxPerPerson: 10,
  holdSeconds: 480,
  opensLater: false,
  opensDate: null,
  opensTime: null,
  waitingRoom: false,
  onExplore: true,
};

/** India's while no venue is chosen. */
export const venueTimezone = (venue: Venue | null) => venue?.timezone ?? INDIA_TIME_ZONE;

export const toEventForm = (setup: Setup, venue: Venue | null): EventForm => {
  const timezone = venueTimezone(venue);
  const opening = setup.salesOpenAt === null ? null : wallClock(setup.salesOpenAt, timezone);
  return {
    name: setup.name,
    ...toTypeForm(setup),
    ...toRulesForm(setup),
    ...toTimesForm(setup, timezone),
    poster: setup.poster,
    video: setup.video,
    videoWords: setup.video?.words ?? '',
    about: setup.description ?? '',
    people: toPeopleForm(setup),
    visit: toVisitForm(setup),
    venueId: setup.venueId,
    free: setup.ticketTypes.every(({ priceMinor }) => priceMinor === 0),
    tickets: toTicketsBySection(setup),
    placeLimits: Object.fromEntries(
      setup.sectionLimits.map(({ sectionId, places }) => [sectionId, String(places)]),
    ),
    batches: toBatchesBySection(setup, venue),
    maxTickets: setup.maxTicketsPerHold,
    limitPerPerson: setup.maxTicketsPerPerson !== null,
    maxPerPerson: setup.maxTicketsPerPerson ?? setup.maxTicketsPerHold,
    holdSeconds: setup.holdTtlSeconds,
    opensLater: opening !== null,
    opensDate: opening?.date ?? null,
    opensTime: opening?.time ?? null,
    waitingRoom: setup.waitingRoom,
    onExplore: setup.onExplore,
  };
};

const toTicketsBySection = ({ ticketTypes }: Setup): EventForm['tickets'] =>
  Object.fromEntries(
    ticketTypes.flatMap(({ name, priceMinor, sectionIds }) =>
      sectionIds.map((id) => [id, { name, price: minorToPrice(priceMinor) }]),
    ),
  );

const toBatchesBySection = ({ ticketTypes }: Setup, venue: Venue | null): EventForm['batches'] => {
  // The form keeps the batches of a ticket under its first section in the venue's order
  const findFirstSection = (sectionIds: string[]) =>
    venue?.sections.find(({ id }) => sectionIds.includes(id))?.id ?? sectionIds[0]!;
  return Object.fromEntries(
    ticketTypes
      .filter(({ batches }) => batches.length > 0)
      .map(({ batches, sectionIds }) => [
        findFirstSection(sectionIds),
        toBatchRows(batches, venueTimezone(venue)),
      ]),
  );
};
