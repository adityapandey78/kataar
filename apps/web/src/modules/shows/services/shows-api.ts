import {
  type AddedDates,
  DATE_SCOPE,
  EVENT_ERROR,
  EVENT_STATUS,
  type EventPeople,
  type ExploreAnswer,
  type FairnessReport,
  HTTP_METHOD,
  type Json,
  type RoomFigures,
  type ShowDates,
  type TicketBatch,
  type Visit,
} from '@kataar/shared';
import { api, ApiError, nullIfNotFound, codeOf } from '@/common/services/api';
import { areBatchesEqual } from '@/modules/shows/helpers/batch-form';
import { START_AGAIN } from '@/modules/shows/helpers/batch-text';
import { arePeopleEqual, toPeopleBody, toPeopleForm } from '@/modules/shows/helpers/people-form';
import { toRulesBody, toRulesForm } from '@/modules/shows/helpers/rules-form';
import { fetchVenues } from '@/modules/shows/services/venues-api';
import type {
  ChangedBatch,
  DateTimes,
  EventBody,
  KindBody,
  PeopleForm,
  RulesForm,
} from '@/modules/shows/types/helpers';
import type { Cancellation, NewDate, Setup, WhichDates } from '@/modules/shows/types/services';

const eventPath = (eventId: string) => `/v1/events/${encodeURIComponent(eventId)}`;

export const eventPartPath = (eventId: string, part: string, which?: WhichDates) =>
  `${eventPath(eventId)}${part}${which ? `?dates=${which}` : ''}`;

const putEventPart = (eventId: string, part: string, body: object, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, eventPartPath(eventId, part, which), body);

const fetchSetup = (eventId: string) => api<Setup>(HTTP_METHOD.GET, eventPath(eventId));
export const setupQuery = (eventId: string) => ({
  key: ['shows', eventId, 'setup'],
  fetch: () => fetchSetup(eventId),
});

/** Every date of an event and its passes, drafts too. An event with a single date is the only one. */
export const fetchDates = (eventId: string) =>
  api<Json<ShowDates>>(HTTP_METHOD.GET, `${eventPath(eventId)}/dates`);
export const datesQuery = (eventId: string) => ({
  key: ['shows', eventId, 'dates'],
  fetch: () => fetchDates(eventId),
});

/** Without that event `setup` and `dates` are null. */
export const formQuery = (eventId: string) => ({
  key: ['shows', eventId, 'form'],
  fetch: async () => {
    const [setup, dates, venues] = await Promise.all([
      nullIfNotFound(fetchSetup(eventId)),
      nullIfNotFound(fetchDates(eventId)),
      fetchVenues(),
    ]);
    return { setup, dates, venues };
  },
});

export const fetchCancellation = (eventId: string) =>
  api<Cancellation>(HTTP_METHOD.GET, `${eventPath(eventId)}/cancellation`);
export const cancellationQuery = (eventId: string) => ({
  key: ['shows', eventId, 'cancellation'],
  fetch: () => fetchCancellation(eventId),
});

export const roomQuery = (eventId: string) => ({
  key: ['shows', eventId, 'room'],
  fetch: () => api<RoomFigures>(HTTP_METHOD.GET, `${eventPath(eventId)}/room`),
});

export const fairnessQuery = (eventId: string) => ({
  key: ['shows', eventId, 'fairness'],
  fetch: () => api<Json<FairnessReport>>(HTTP_METHOD.GET, `${eventPath(eventId)}/fairness`),
});

/** Null while Explore does not show it. */
export const placeQuery = (eventId: string) => ({
  key: ['shows', eventId, 'place'],
  fetch: () =>
    api<Json<ExploreAnswer>>(HTTP_METHOD.GET, `${eventPath(eventId)}/explore`).then(
      ({ place }) => place,
    ),
});

export const createShow = (body: EventBody) => api<Setup>(HTTP_METHOD.POST, '/v1/events', body);

/** What is left out goes back to its default, so the body is always whole. */
export const changeShow = (
  { id, version }: Pick<Setup, 'id' | 'version'>,
  body: EventBody,
  which?: WhichDates,
) => api<Setup>(HTTP_METHOD.PUT, eventPartPath(id, '', which), { ...body, version });

/** Answers what it was. One that is gone already is deleted, as it was asked: the first answer may have been lost. */
export const deleteShow = async (eventId: string): Promise<Setup | null> => {
  const setup = await nullIfNotFound(fetchSetup(eventId));
  if (setup) {
    await nullIfNotFound(api(HTTP_METHOD.DELETE, eventPath(eventId)));
  }
  return setup;
};

export const addDates = (eventId: string, dates: DateTimes[]) =>
  api<Json<AddedDates>>(HTTP_METHOD.POST, `${eventPath(eventId)}/dates`, { dates });

/** Whoever asks again because an answer was lost is refused for what the first try has done. That is what they wanted, and no failure, unless sales were closed since. */
const acceptIfOnSale = (eventId: string, code: string) => async (error: unknown) => {
  const isRefusedForThis = codeOf(error) === code;
  if (!isRefusedForThis || (await fetchSetup(eventId)).status !== EVENT_STATUS.ON_SALE) {
    throw error;
  }
};

/** With a `version`, only while the event is still as it was then. */
export const publishShow = (eventId: string, version?: string, which?: WhichDates) =>
  api(HTTP_METHOD.POST, eventPartPath(eventId, '/publish', which), { version }).catch(
    acceptIfOnSale(eventId, EVENT_ERROR.NOT_DRAFT),
  );

/** Until sales have opened. Without a time: now. */
export const changeOpening = (
  eventId: string,
  opening: { salesOpenAt: string | null; waitingRoom: boolean },
  which?: WhichDates,
): Promise<unknown> => {
  const changed = putEventPart(eventId, '/opening', opening, which);
  return opening.salesOpenAt === null
    ? changed.catch(acceptIfOnSale(eventId, EVENT_ERROR.SALES_OPENED))
    : changed;
};

/** Holds that were placed before can still be paid for. */
export const closeSales = (eventId: string, which?: WhichDates) =>
  api(HTTP_METHOD.POST, eventPartPath(eventId, '/close', which));
export const reopenSales = (eventId: string, which?: WhichDates) =>
  api(HTTP_METHOD.POST, eventPartPath(eventId, '/reopen', which));

/** For good. Asked for twice, it is done once. */
export const cancelShow = (eventId: string) =>
  api(HTTP_METHOD.POST, `${eventPath(eventId)}/cancel`);

/** All that the payment company has refused. Asked for twice, each is sent once. */
export const retryRefunds = (eventId: string) =>
  api(HTTP_METHOD.POST, `${eventPath(eventId)}/refunds/retry`);

export const changeDescription = (eventId: string, description: string, which?: WhichDates) =>
  putEventPart(eventId, '/description', { description: description.trim() || null }, which);

export const changePoster = (eventId: string, pictureId: string | null, which?: WhichDates) =>
  putEventPart(eventId, '/poster', { pictureId }, which);

export const changeType = (eventId: string, kind: KindBody, which?: WhichDates) =>
  putEventPart(eventId, '/type', kind, which);

export const changeRules = (eventId: string, rules: RulesForm, which?: WhichDates) =>
  putEventPart(eventId, '/rules', toRulesBody(rules), which);

export const changeVisit = (eventId: string, visit: Partial<Visit>, which?: WhichDates) =>
  putEventPart(eventId, '/visit', visit, which);

export const changeExplore = (eventId: string, onExplore: boolean, which?: WhichDates) =>
  putEventPart(eventId, '/explore', { onExplore }, which);

// The same, refused when the event is no longer as it was on the page: `seen` is what stood there

const createChangedMeanwhileError = (whatNow = 'This is how it is now.') =>
  new ApiError(409, EVENT_ERROR.CHANGED, `Somebody has changed this event meanwhile. ${whatNow}`);

/** Whoever is not in the lists is gone, so nobody may have changed them since. */
export const changePeople = async (
  eventId: string,
  seen: Json<EventPeople>,
  people: PeopleForm,
  which?: WhichDates,
): Promise<void> => {
  const setup = await fetchSetup(eventId);
  const currentPeople = toPeopleForm(setup);
  const isDone = arePeopleEqual(currentPeople, people);
  // Sent again after an answer that was lost: the first try has done it. The other dates may still name others
  if (isDone && which !== DATE_SCOPE.ALL_COMING) {
    return;
  }
  if (!isDone && !arePeopleEqual(currentPeople, toPeopleForm(seen))) {
    throw createChangedMeanwhileError(
      'Press Cancel to see who is named now, then change it again.',
    );
  }
  await putEventPart(
    eventId,
    '/people',
    { ...toPeopleBody(people), version: setup.version },
    which,
  );
};

/** Once. The same end again says that a guess was right. A guess moves with the start, and so does what is meant by a time. */
export const saveEnd = async (
  eventId: string,
  seen: Pick<Setup, 'startsAt' | 'endsAt'>,
  endsAt: string,
  which?: WhichDates,
): Promise<void> => {
  const setup = await fetchSetup(eventId);
  if (setup.startsAt !== seen.startsAt || setup.endsAt !== seen.endsAt) {
    throw createChangedMeanwhileError();
  }
  await putEventPart(eventId, '/end', { endsAt }, which);
};

/** Only while it is on sale. Everybody with a ticket is written to once, also when this is sent twice. */
export const moveShow = async (
  eventId: string,
  seen: Pick<Setup, 'startsAt' | 'endsAt'>,
  newDate: NewDate,
): Promise<void> => {
  const { startsAt, endsAt, version } = await fetchSetup(eventId);
  // It may have been moved by a first try whose answer was lost, and then the same again is right
  const isDone = startsAt === newDate.startsAt;
  if (!isDone && (startsAt !== seen.startsAt || endsAt !== seen.endsAt)) {
    throw createChangedMeanwhileError();
  }
  await putEventPart(eventId, '/date', { ...newDate, version });
};

/** With the languages and terms as they are by now, because they are saved together. */
export const saveAllAges = async (eventId: string, which?: WhichDates): Promise<void> => {
  const setup = await fetchSetup(eventId);
  if (setup.minAge !== null) {
    throw createChangedMeanwhileError();
  }
  await changeRules(eventId, { ...toRulesForm(setup), allAges: true }, which);
};

/** All batches of one ticket. What of them cannot change any more goes back as it came. Without `seen`, a form that was open for long would bring old prices back. */
export const changeBatches = async (
  eventId: string,
  ticketType: string,
  seen: Json<TicketBatch>[],
  batches: ChangedBatch[],
): Promise<void> => {
  const { ticketTypes, version } = await fetchSetup(eventId);
  const currentBatches = ticketTypes.find(({ name }) => name === ticketType)?.batches ?? [];
  // Sent again after an answer that was lost: the first try has done it
  const endsOneNow = batches.some(({ endsNow }) => endsNow);
  if (!endsOneNow && areBatchesEqual(currentBatches, batches)) {
    return;
  }
  if (!areBatchesEqual(currentBatches, seen)) {
    throw createChangedMeanwhileError(START_AGAIN);
  }
  await putEventPart(eventId, '/batches', { ticketType, batches, version });
};
