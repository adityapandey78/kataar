import {
  type AddedDates,
  DATE_SCOPE,
  type DateScope,
  EVENT_ERROR,
  EVENT_STATUS,
  type EventCancellation,
  type EventPeople,
  type EventSetup,
  type ExploreAnswer,
  type FairnessReport,
  HTTP_METHOD,
  type Json,
  MAP_ERROR,
  type RoomFigures,
  type ShowDates,
  type TicketBatch,
  type VenueDetails,
  type VenueList,
  type Visit,
} from '@kataar/shared';
import { api, ApiError, orNull } from '@/common/services/api';
import { type ChangedBatch, sameBatches, START_AGAIN } from '@/modules/shows/helpers/batch-form';
import {
  type EventBody,
  type KindBody,
  rulesBody,
  rulesOf,
  type RulesForm,
} from '@/modules/shows/helpers/event-form';
import type { DateTimes } from '@/modules/shows/helpers/form-times';
import {
  peopleBody,
  type PeopleForm,
  peopleFrom,
  samePeople,
} from '@/modules/shows/helpers/people-form';
import { type PlaceForm, toPlaceBody } from '@/modules/shows/helpers/place-form';
import type { VenueBody } from '@/modules/shows/helpers/venue-form';
import type { toMapBody } from '@/modules/shows/helpers/venue-map';

export type Venue = Json<VenueList>['venues'][number];
export type VenueWithMap = Json<VenueDetails>;
export type Setup = Json<EventSetup>;
export type Cancellation = Json<EventCancellation>;

/** With `DATE_SCOPE.ALL_COMING` also for every other date of its series that is still to come and that the change fits. */
export type WhichDates = DateScope | undefined;

const pathOf = (eventId: string) => `/v1/events/${encodeURIComponent(eventId)}`;
/** What is changed about an event, for one date or for all that are coming. */
export const partOf = (eventId: string, part: string, which?: WhichDates) =>
  `${pathOf(eventId)}${part}${which ? `?dates=${which}` : ''}`;

/** Whoever asks again because an answer was lost is refused for what the first try has done. That is what they wanted, and no failure, unless sales were closed since. */
const unlessOnSale = (eventId: string, code: string) => async (error: unknown) => {
  if (
    !(error instanceof ApiError && error.code === code) ||
    (await fetchSetup(eventId)).status !== EVENT_STATUS.ON_SALE
  ) {
    throw error;
  }
};

/** With a `version`, only while the event is still as it was then. */
export const publishShow = (eventId: string, version?: string, which?: WhichDates) =>
  api(HTTP_METHOD.POST, partOf(eventId, '/publish', which), { version }).catch(
    unlessOnSale(eventId, EVENT_ERROR.NOT_DRAFT),
  );
export const createShow = (body: EventBody) => api<Setup>(HTTP_METHOD.POST, '/v1/events', body);
/** Drafts only. What is left out goes back to its default, so the body is always whole. */
export const changeShow = (
  { id, version }: Pick<Setup, 'id' | 'version'>,
  body: EventBody,
  which?: WhichDates,
) => api<Setup>(HTTP_METHOD.PUT, partOf(id, '', which), { ...body, version });
/** Drafts only. Answers what it was. One that is gone already is deleted, as it was asked: the first answer may have been lost. */
export const deleteShow = async (eventId: string): Promise<Setup | null> => {
  const before = await orNull(fetchSetup(eventId));
  if (before) {
    await orNull(api(HTTP_METHOD.DELETE, pathOf(eventId)));
  }
  return before;
};
/** Holds that were placed before can still be paid for. */
export const closeSales = (eventId: string, which?: WhichDates) =>
  api(HTTP_METHOD.POST, partOf(eventId, '/close', which));
export const reopenSales = (eventId: string, which?: WhichDates) =>
  api(HTTP_METHOD.POST, partOf(eventId, '/reopen', which));
/** For good. Asked for twice, it is done once. */
export const cancelShow = (eventId: string) => api(HTTP_METHOD.POST, `${pathOf(eventId)}/cancel`);
/** Whom it concerns when an event is cancelled or moved, and how far its refunds are. */
export const fetchCancellation = (eventId: string) =>
  api<Cancellation>(HTTP_METHOD.GET, `${pathOf(eventId)}/cancellation`);
export const cancellationQuestion = (eventId: string) => ({
  key: ['shows', eventId, 'cancellation'],
  ask: () => fetchCancellation(eventId),
});
/** All that the payment company has refused. Asked for twice, each is sent once. */
export const retryRefunds = (eventId: string) =>
  api(HTTP_METHOD.POST, `${pathOf(eventId)}/refunds/retry`);
/** Also for an event on sale. Empty words take it away. */
export const changeDescription = (eventId: string, words: string, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, partOf(eventId, '/description', which), {
    description: words.trim() || null,
  });
/** Also for an event on sale. Without a picture we draw one. */
export const changePoster = (eventId: string, pictureId: string | null, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, partOf(eventId, '/poster', which), { pictureId });
/** Until sales have opened. Without a time: now. */
export const changeOpening = (
  eventId: string,
  opening: { salesOpenAt: string | null; waitingRoom: boolean },
  which?: WhichDates,
): Promise<unknown> => {
  const changed = api(HTTP_METHOD.PUT, partOf(eventId, '/opening', which), opening);
  return opening.salesOpenAt === null
    ? changed.catch(unlessOnSale(eventId, EVENT_ERROR.SALES_OPENED))
    : changed;
};
export const changeType = (eventId: string, kind: KindBody, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, partOf(eventId, '/type', which), kind);
/** Also for an event on sale. */
export const changeRules = (eventId: string, rules: RulesForm, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, partOf(eventId, '/rules', which), rulesBody(rules));
/** Also for an event on sale. */
export const changeVisit = (eventId: string, visit: Partial<Visit>, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, partOf(eventId, '/visit', which), visit);
const changedMeanwhile = (then = 'This is how it is now.') =>
  new ApiError(409, EVENT_ERROR.CHANGED, `Somebody has changed this event meanwhile. ${then}`);
/** Also for an event on sale. Whoever is not in the lists is gone, so it is refused when the lists are no longer those that were `seen`. */
export const changePeople = async (
  eventId: string,
  seen: Json<EventPeople>,
  people: PeopleForm,
  which?: WhichDates,
): Promise<void> => {
  const now = await fetchSetup(eventId);
  const isDone = samePeople(peopleFrom(now), people);
  // Sent again after an answer that was lost: the first try has done it. The other dates may still name others
  if (isDone && which !== DATE_SCOPE.ALL_COMING) {
    return;
  }
  if (!isDone && !samePeople(peopleFrom(now), peopleFrom(seen))) {
    throw changedMeanwhile('Press Cancel to see who is named now, then change it again.');
  }
  await api(HTTP_METHOD.PUT, partOf(eventId, '/people', which), {
    ...peopleBody(people),
    version: now.version,
  });
};
/** Once, also for an event on sale. The same again says that a guess was right. `seen` is what was on the page: a guess moves with the start, and so does what is meant by a time. */
export const sayEnd = async (
  eventId: string,
  seen: Pick<Setup, 'startsAt' | 'endsAt'>,
  endsAt: string,
  which?: WhichDates,
): Promise<void> => {
  const now = await fetchSetup(eventId);
  if (now.startsAt !== seen.startsAt || now.endsAt !== seen.endsAt) {
    throw changedMeanwhile();
  }
  await api(HTTP_METHOD.PUT, partOf(eventId, '/end', which), { endsAt });
};
export type NewDate = Pick<Setup, 'startsAt' | 'doorsAt'> & { endsAt?: string };
/** Of an event on sale. Everybody with a ticket is written to once, also when this is sent twice. */
export const moveShow = async (
  eventId: string,
  seen: Pick<Setup, 'startsAt' | 'endsAt'>,
  to: NewDate,
): Promise<void> => {
  const { startsAt, endsAt, version } = await fetchSetup(eventId);
  // It may have been moved by a first try whose answer was lost, and then the same again is right
  if (startsAt !== to.startsAt && (startsAt !== seen.startsAt || endsAt !== seen.endsAt)) {
    throw changedMeanwhile();
  }
  await api(HTTP_METHOD.PUT, `${pathOf(eventId)}/date`, { ...to, version });
};
/** With the languages and terms as they are by now, because they are saved together. */
export const sayAllAges = async (eventId: string, which?: WhichDates): Promise<void> => {
  const now = await fetchSetup(eventId);
  if (now.minAge !== null) {
    throw changedMeanwhile();
  }
  await changeRules(eventId, { ...rulesOf(now), allAges: true }, which);
};
/** All batches of one ticket. What of them cannot change any more goes back as it came. Refused when they are no longer those that were `seen`, or a form that was open for long would bring old prices back. */
export const changeBatches = async (
  eventId: string,
  ticketType: string,
  seen: Json<TicketBatch>[],
  batches: ChangedBatch[],
): Promise<void> => {
  const { ticketTypes, version } = await fetchSetup(eventId);
  const now = ticketTypes.find(({ name }) => name === ticketType)?.batches ?? [];
  // Sent again after an answer that was lost: the first try has done it
  if (!batches.some(({ endsNow }) => endsNow) && sameBatches(now, batches)) {
    return;
  }
  if (!sameBatches(now, seen)) {
    throw changedMeanwhile(START_AGAIN);
  }
  await api(HTTP_METHOD.PUT, `${pathOf(eventId)}/batches`, { ticketType, batches, version });
};
/** Also for an event on sale. */
export const changeExplore = (eventId: string, onExplore: boolean, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, partOf(eventId, '/explore', which), { onExplore });
export const roomQuestion = (eventId: string) => ({
  key: ['shows', eventId, 'room'],
  ask: () => api<RoomFigures>(HTTP_METHOD.GET, `${pathOf(eventId)}/room`),
});
export const fairnessQuestion = (eventId: string) => ({
  key: ['shows', eventId, 'fairness'],
  ask: () => api<Json<FairnessReport>>(HTTP_METHOD.GET, `${pathOf(eventId)}/fairness`),
});
/** Null while Explore does not show it. */
export const placeQuestion = (eventId: string) => ({
  key: ['shows', eventId, 'place'],
  ask: () =>
    api<Json<ExploreAnswer>>(HTTP_METHOD.GET, `${pathOf(eventId)}/explore`).then(
      ({ place }) => place,
    ),
});
const fetchSetup = (eventId: string) => api<Setup>(HTTP_METHOD.GET, pathOf(eventId));
export const setupQuestion = (eventId: string) => ({
  key: ['shows', eventId, 'setup'],
  ask: () => fetchSetup(eventId),
});

/** Every date of an event and its passes, drafts too. One with a single date is there by itself. */
export const fetchDates = (eventId: string) =>
  api<Json<ShowDates>>(HTTP_METHOD.GET, `${pathOf(eventId)}/dates`);
export const datesQuestion = (eventId: string) => ({
  key: ['shows', eventId, 'dates'],
  ask: () => fetchDates(eventId),
});
/** Drafts like the event, at other times. */
export const addDates = (eventId: string, dates: DateTimes[]) =>
  api<Json<AddedDates>>(HTTP_METHOD.POST, `${pathOf(eventId)}/dates`, { dates });

export const fetchVenues = () =>
  api<Json<VenueList>>(HTTP_METHOD.GET, '/v1/venues').then(({ venues }) => venues);
export const venuesQuestion = { key: ['venues'], ask: fetchVenues };
/** What the form of an event begins with. Without that event `setup` and `dates` are null. */
export const formQuestion = (eventId: string) => ({
  key: ['shows', eventId, 'form'],
  ask: async () => {
    const [setup, dates, venues] = await Promise.all([
      orNull(fetchSetup(eventId)),
      orNull(fetchDates(eventId)),
      fetchVenues(),
    ]);
    return { setup, dates, venues };
  },
});
export const fetchVenue = (venueId: string) =>
  api<VenueWithMap>(HTTP_METHOD.GET, `/v1/venues/${encodeURIComponent(venueId)}`);
export const venueQuestion = (venueId: string) => ({
  key: ['venues', venueId],
  ask: () => orNull(fetchVenue(venueId)),
});
export const createVenue = (body: VenueBody) =>
  api<VenueWithMap>(HTTP_METHOD.POST, '/v1/venues', body);
/** Replaces the address and all gates. */
export const savePlace = (venueId: string, form: PlaceForm) =>
  api<VenueWithMap>(
    HTTP_METHOD.PUT,
    `/v1/venues/${encodeURIComponent(venueId)}/place`,
    toPlaceBody(form),
  );
/** Without sections: takes the map away. */
export const saveMap = (venueId: string, body: ReturnType<typeof toMapBody>) =>
  api<VenueWithMap>(HTTP_METHOD.PUT, `/v1/venues/${encodeURIComponent(venueId)}/map`, body);
/** Only while there is none, or the newer map of somebody else would be lost. */
export const putMapBack = async (
  venueId: string,
  body: ReturnType<typeof toMapBody>,
): Promise<void> => {
  const { sections } = await fetchVenue(venueId);
  // ponytail: one that is saved between this look and the next line is overruled, until the API takes the version it should replace, as for events
  if (sections.some(({ placement }) => placement)) {
    throw new ApiError(409, MAP_ERROR.DRAWN_MEANWHILE, 'Somebody has drawn a new map meanwhile.');
  }
  await saveMap(venueId, body);
};
