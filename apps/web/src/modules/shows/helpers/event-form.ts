import {
  categoryOfType,
  EVENT_CATEGORY,
  type EventCategory,
  type EventKind,
  type EventType,
  type Json,
  type Language,
  MAX_AGE,
  MAX_EVENT_DESCRIPTION,
  MAX_EVENT_NAME,
  MAX_TERMS,
  MAX_TICKET_NAME,
  MAX_TICKET_TYPES,
  type Picture,
  SECTION_KIND,
  type TicketBatch,
  type ValueOf,
  valuesOf,
  type Video,
  type Visit,
} from '@kataar/shared';
import { formatCount, plural } from '@/common/helpers/format';
import { momentAt, wallClock } from '@/common/helpers/wall-clock';
import { TIMES_SHAPE } from '@/modules/shows/constants/form';
import {
  batchErrors,
  type BatchRow,
  batchesToSend,
  rowsFrom,
} from '@/modules/shows/helpers/batch-form';
import {
  type DateTimes,
  NO_TIMES,
  salesEndErrors,
  salesEndMoment,
  startOf,
  timeErrors,
  type TimesForm,
  timesFrom,
  timesToSend,
} from '@/modules/shows/helpers/form-times';
import {
  NOBODY,
  type PeopleBody,
  peopleBody,
  peopleErrors,
  type PeopleForm,
  peopleFrom,
} from '@/modules/shows/helpers/people-form';
import { CURRENCY, minorToPrice, PRICE_RULE, priceToMinor } from '@/modules/shows/helpers/price';
import { PASSED } from '@/modules/shows/helpers/series-form';
import { SOMETHING_ELSE, type TypeChoice } from '@/modules/shows/helpers/type-choice';
import {
  EMPTY_VISIT,
  visitBody,
  visitErrors,
  type VisitForm,
  visitFormOf,
  venueWords,
} from '@/modules/shows/helpers/visit-form';
import { wholeNumber } from '@/modules/shows/helpers/whole-number';
import type { Setup, Venue } from '@/modules/shows/services/shows-api';

export const STEP = {
  DETAILS: 'details',
  VENUE: 'venue',
  TICKETS: 'tickets',
  REVIEW: 'review',
} as const;
export type Step = ValueOf<typeof STEP>;
export const STEPS = valuesOf(STEP);

/** Of an event whose venue is not chosen yet. */
const HOME_ZONE = 'Asia/Kolkata';
export const zoneOf = (venue: Venue | null) => venue?.timezone ?? HOME_ZONE;

/** What somebody has to know before they buy. */
export interface RulesForm {
  /** As typed. Empty: nobody has said. */
  minAge: string;
  /** Somebody has said that everybody may come. Never together with an age. */
  allAges: boolean;
  languages: Language[];
  terms: string;
}

export interface EventForm extends TimesForm, RulesForm {
  name: string;
  type: TypeChoice;
  /** What its organizer calls it when none of ours fits. Kept while another type is chosen. */
  ownType: string;
  /** Null: we draw one. */
  poster: Picture | null;
  video: Json<Video> | null;
  /** What is said in it. */
  videoWords: string;
  about: string;
  people: PeopleForm;
  visit: VisitForm;
  venueId: string | null;
  free: boolean;
  /** By section. A section nobody has touched yet is not in it. */
  tickets: Record<string, { name: string; price: string }>;
  /** Of standing sections that sell fewer places than they have, as typed. By section. */
  places: Record<string, string>;
  /** By the first section of a ticket. One that sells at one price is not in it. */
  batches: Record<string, BatchRow[]>;
  /** In one order. */
  maxTickets: number;
  limitPerPerson: boolean;
  /** In all orders of one account together. Never below `maxTickets`, and kept while there is no limit. */
  maxPerPerson: number;
  holdSeconds: number;
  /** Whether sales open by themselves at a set time, or as soon as the event is put on sale. */
  opensLater: boolean;
  opensDate: string | null;
  opensTime: string | null;
  waitingRoom: boolean;
  /** Strangers may find it there. */
  onExplore: boolean;
}

export const aboutProblem = (words: string): string | null =>
  words.trim().length > MAX_EVENT_DESCRIPTION
    ? `Use at most ${formatCount(MAX_EVENT_DESCRIPTION)} characters.`
    : null;

export type TypeForm = Pick<EventForm, 'type' | 'ownType'>;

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
  people: NOBODY,
  visit: EMPTY_VISIT,
  venueId: null,
  free: false,
  tickets: {},
  places: {},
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

/** What is wrong, by field. */
export type Errors = Record<string, string>;
export const isEmpty = (errors: Errors) => Object.keys(errors).length === 0;
export const only = (errors: Errors, shown: (field: string) => boolean): Errors =>
  Object.fromEntries(Object.entries(errors).filter(([field]) => shown(field)));

type Section = Venue['sections'][number];

/** Seats have rows and numbers, and which of them to leave out would be a question of its own. */
export const canSellFewer = ({ kind }: Section) => kind === SECTION_KIND.GENERAL_ADMISSION;

/** Null: all it has. */
const fewerPlaces = ({ places }: Pick<EventForm, 'places'>, section: Section): number | null => {
  const typed = canSellFewer(section) ? places[section.id] : undefined;
  const count = typed === undefined ? null : wholeNumber(typed, section.capacity);
  return count === section.capacity ? null : count;
};

export interface TicketRow {
  /** With the places it sells. */
  section: Section;
  /** All it has. */
  most: number;
  name: string;
  price: string;
}

/** One row per section, named after it until someone names it otherwise. */
export const ticketRows = (
  form: Pick<EventForm, 'tickets' | 'places'>,
  venue: Venue,
): TicketRow[] =>
  venue.sections.map((section) => ({
    section: { ...section, capacity: fewerPlaces(form, section) ?? section.capacity },
    most: section.capacity,
    name: form.tickets[section.id]?.name ?? section.name,
    price: form.tickets[section.id]?.price ?? '',
  }));

/** Takes "this price for all" back. A price typed since then stays, and so does every name. */
export const pricesBack = (
  now: EventForm['tickets'],
  before: EventForm['tickets'],
  forAll: string,
): EventForm['tickets'] =>
  Object.fromEntries(
    Object.entries(now).map(([id, ticket]) => [
      id,
      ticket.price === forAll ? { ...ticket, price: before[id]?.price ?? '' } : ticket,
    ]),
  );

const keyOf = (name: string) => name.trim().toLowerCase();

export interface TicketType {
  name: string;
  priceMinor: number;
  sections: Venue['sections'];
  /** None: all at one price. */
  batches: BatchRow[];
}

/** Sections with the same ticket name are one ticket. */
export const ticketTypes = (form: EventForm, venue: Venue): TicketType[] => {
  return [...Map.groupBy(ticketRows(form, venue), ({ name }) => keyOf(name)).values()].map(
    (rows) => ({
      name: rows[0]!.name.trim(),
      priceMinor: form.free ? 0 : (priceToMinor(rows[0]!.price) ?? 0),
      sections: rows.map(({ section }) => section),
      batches: form.free ? [] : (form.batches[rows[0]!.section.id] ?? []),
    }),
  );
};

export const placesOf = (sections: { capacity: number }[]) =>
  sections.reduce((sum, { capacity }) => sum + capacity, 0);

export const ifAllSell = (types: TicketType[]) =>
  types.reduce((sum, { priceMinor, sections }) => sum + priceMinor * placesOf(sections), 0);

/** Whoever may take more in one order may have at least as many in all. */
export const withMaxTickets = (
  { maxPerPerson }: Pick<EventForm, 'maxPerPerson'>,
  maxTickets: number,
) => ({ maxTickets, maxPerPerson: Math.max(maxPerPerson, maxTickets) });

/** Both limits in one sentence; `perPerson` null: there is none. */
export const limitWords = (inOneOrder: number, perPerson: number | null): string =>
  `Up to ${plural(inOneOrder, 'ticket')} in one order${perPerson === null ? ', with no limit' : ` and ${perPerson}`} per person.`;

/** When sales open by themselves; null when they open with the event, or while it is not chosen. */
export const openingOf = (
  { opensLater, opensDate, opensTime }: Pick<EventForm, 'opensLater' | 'opensDate' | 'opensTime'>,
  timezone: string,
): number | null =>
  opensLater && opensDate && opensTime ? momentAt(opensDate, opensTime, timezone) : null;

export const openingErrors = (
  form: Pick<EventForm, 'opensLater' | 'opensDate' | 'opensTime'>,
  start: number | null,
  timezone: string,
  now: number,
): Errors => {
  const errors: Errors = {};
  if (!form.opensLater) {
    return errors;
  }
  if (!form.opensDate) {
    errors.opensDate = 'Choose the day sales open.';
  }
  if (!form.opensTime) {
    errors.opensTime = 'Choose the time sales open.';
  }
  const opening = openingOf(form, timezone);
  if (opening === null) {
    return errors;
  }
  if (opening <= now) {
    errors.opensTime = PASSED;
  } else if (start !== null && opening >= start) {
    errors.opensTime = 'Sales must open before the event starts.';
  }
  return errors;
};

export const typeErrors = ({ type, ownType }: TypeForm): Errors => {
  if (!type) {
    return { type: 'Choose what it is, so buyers can find it.' };
  }
  return type === SOMETHING_ELSE && !ownType.trim()
    ? { ownType: 'Tell us in a word or two what it is.' }
    : {};
};

export const rulesErrors = ({ minAge, terms }: RulesForm): Errors => {
  const errors: Errors = {};
  if (minAge.trim() && !wholeNumber(minAge, MAX_AGE)) {
    errors.minAge = `Use a number from 1 to ${MAX_AGE}.`;
  }
  if (terms.trim().length > MAX_TERMS) {
    errors.terms = `Use at most ${formatCount(MAX_TERMS)} characters.`;
  }
  return errors;
};

const detailErrors = (form: EventForm, venue: Venue | null, now: number): Errors => {
  const errors: Errors = {};
  if (!form.name.trim()) {
    errors.name = 'Give the event a name.';
  }
  Object.assign(errors, typeErrors(form));
  Object.assign(errors, timeErrors(form, zoneOf(venue), now));
  const tooLong = aboutProblem(form.about);
  if (tooLong) {
    errors.about = tooLong;
  }
  return {
    ...errors,
    ...visitErrors(form.visit, eventKindOf(form)),
    ...peopleErrors(form.people),
    ...rulesErrors(form),
  };
};

const ticketErrors = (form: EventForm, venue: Venue | null, now: number): Errors => {
  if (!venue) {
    return {};
  }
  const { timezone } = venue;
  const errors = {
    ...openingErrors(form, startOf(form, timezone), timezone, now),
    ...salesEndErrors(form, timezone, openingOf(form, timezone), now),
  };
  const prices = new Map<string, number>();
  for (const { section, most, name, price } of ticketRows(form, venue)) {
    const key = keyOf(name);
    const typed = canSellFewer(section) && form.places[section.id]?.trim();
    if (typed && wholeNumber(typed, most) === null) {
      errors[`places:${section.id}`] = `Type a number from 1 to ${formatCount(most)}.`;
    }
    if (!key || name.trim().length > MAX_TICKET_NAME) {
      errors[`ticket:${section.id}`] = 'Name this ticket.';
    }
    if (form.free) {
      continue;
    }
    const minor = priceToMinor(price);
    if (!price.trim()) {
      errors[`price:${section.id}`] = 'Type a price, or 0 for free.';
    } else if (minor === null) {
      errors[`price:${section.id}`] = PRICE_RULE;
    } else if (key && (prices.get(key) ?? minor) !== minor) {
      errors[`price:${section.id}`] =
        `"${name.trim()}" has two prices. Give them different names, or the same price.`;
    } else {
      prices.set(key, minor);
    }
  }
  const types = ticketTypes(form, venue);
  const [salesOpen, salesEnd] = [
    openingOf(form, timezone),
    salesEndMoment(form, timezone) ?? startOf(form, timezone),
  ];
  for (const { batches, sections } of types) {
    const [{ id }] = sections as [Venue['sections'][number]];
    const lastPriceMinor = priceToMinor(form.tickets[id]?.price ?? '');
    for (const [field, words] of Object.entries(
      batchErrors(batches, {
        lastPriceMinor,
        places: placesOf(sections),
        timezone,
        salesOpen,
        salesEnd,
        now,
      }),
    )) {
      // The last batch has no price of its own to type
      const isLastPrice = field === `${batches.at(-1)!.key}.price`;
      errors[isLastPrice ? `price:${id}` : `batch:${id}:${field}`] ??= words;
    }
  }
  if (types.length > MAX_TICKET_TYPES) {
    errors.tickets = `Use at most ${MAX_TICKET_TYPES} different tickets. Give sections with one price the same ticket name.`;
  }
  return errors;
};

export const errorsIn = (step: Step, form: EventForm, venue: Venue | null, now: number): Errors => {
  switch (step) {
    case STEP.DETAILS:
      return detailErrors(form, venue, now);
    case STEP.VENUE:
      return venue ? {} : { venue: venueWords(eventKindOf(form)).missing };
    case STEP.TICKETS:
      return ticketErrors(form, venue, now);
    case STEP.REVIEW:
      return {};
  }
};

/** The step asked for, or the first one before it that is not finished. */
export const reachable = (
  asked: string | null,
  form: EventForm,
  venue: Venue | null,
  now: number,
): Step => {
  const wanted = Math.max(
    STEPS.findIndex((step) => step === asked),
    0,
  );
  return (
    STEPS.slice(0, wanted).find(
      (step) => Object.keys(errorsIn(step, form, venue, now)).length > 0,
    ) ?? STEPS[wanted]!
  );
};

/** What an event is, as the API takes it. The category follows from it. */
export type KindBody = { type: EventType } | { suggestedType: string };

export interface EventBody extends PeopleBody, Partial<Visit> {
  venueId: string;
  name: string;
  posterId: string | null;
  videoId: string | null;
  videoWords: string | null;
  description?: string;
  type?: EventType;
  suggestedType?: string;
  minAge?: number;
  allAges: boolean;
  languages: Language[];
  terms?: string;
  startsAt: string;
  endsAt?: string;
  endIsGuess: boolean;
  doorsAt?: string;
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  maxTicketsPerPerson?: number;
  salesOpenAt?: string;
  salesEndAt?: string;
  waitingRoom: boolean;
  onExplore: boolean;
  ticketTypes: {
    name: string;
    priceMinor: number;
    currency: string;
    sectionIds: string[];
    batches?: Json<TicketBatch>[];
  }[];
  sectionLimits: { sectionId: string; places: number }[];
  moreDates?: DateTimes[];
  /** One date of the series that this event is a pass for. */
  passFor?: string;
}

/** Only for a form without errors. */
export const kindOf = ({ type, ownType }: TypeForm): KindBody =>
  type && type !== SOMETHING_ELSE ? { type } : { suggestedType: ownType.trim() };

/** Nothing is asked of an event before it says what it is, or when none of our types fits. */
export const eventKindOf = ({ type }: Pick<TypeForm, 'type'>): EventKind =>
  type && type !== SOMETHING_ELSE
    ? { type, category: categoryOfType(type) }
    : { type: null, category: EVENT_CATEGORY.OTHER };

/** The other way round. Nothing is chosen for an event that was made before there were types. */
export const typeOf = ({
  type,
  suggestedType,
}: Pick<Setup, 'type' | 'suggestedType'>): TypeForm => ({
  type: type ?? (suggestedType ? SOMETHING_ELSE : ''),
  ownType: suggestedType ?? '',
});

/** What the API is sent for an event that is on sale. Only for a form without errors. */
export const rulesBody = ({ minAge, allAges, languages, terms }: RulesForm) => ({
  minAge: wholeNumber(minAge, MAX_AGE),
  allAges,
  languages,
  terms: terms.trim() || null,
});
export type Rules = Pick<Setup, 'minAge' | 'allAges' | 'languages' | 'terms'>;
export const rulesOf = ({ minAge, allAges, languages, terms }: Rules): RulesForm => ({
  minAge: minAge === null ? '' : String(minAge),
  allAges,
  languages,
  terms: terms ?? '',
});

/** What the API is sent. Only for a form without errors. */
export const toBody = (form: EventForm, venue: Venue): EventBody => {
  const description = form.about.trim();
  const opening = openingOf(form, venue.timezone);
  const { minAge, allAges, languages, terms } = rulesBody(form);
  return {
    venueId: venue.id,
    name: form.name.trim(),
    posterId: form.poster?.id ?? null,
    videoId: form.video?.id ?? null,
    videoWords: form.videoWords.trim() || null,
    ...(description && { description }),
    ...kindOf(form),
    ...(minAge !== null && { minAge }),
    allAges,
    languages,
    ...(terms !== null && { terms }),
    ...peopleBody(form.people),
    ...visitBody(form.visit, eventKindOf(form)),
    ...timesToSend(form, venue.timezone),
    holdTtlSeconds: form.holdSeconds,
    maxTicketsPerHold: form.maxTickets,
    ...(form.limitPerPerson && { maxTicketsPerPerson: form.maxPerPerson }),
    ...(opening !== null && { salesOpenAt: new Date(opening).toISOString() }),
    waitingRoom: form.waitingRoom,
    onExplore: form.onExplore,
    ticketTypes: ticketTypes(form, venue).map(({ name, priceMinor, sections, batches }) => ({
      name,
      priceMinor,
      currency: CURRENCY,
      sectionIds: sections.map(({ id }) => id),
      ...(batches.length > 0 && { batches: batchesToSend(batches, priceMinor, venue.timezone) }),
    })),
    sectionLimits: venue.sections.flatMap((section) => {
      const places = fewerPlaces(form, section);
      return places === null ? [] : [{ sectionId: section.id, places }];
    }),
  };
};

/** A saved draft, as if it had just been typed. */
export const fromSetup = (setup: Setup, venue: Venue | null): EventForm => {
  const { ticketTypes: types } = setup;
  const timezone = zoneOf(venue);
  const opening = setup.salesOpenAt === null ? null : wallClock(setup.salesOpenAt, timezone);
  const firstOf = (sectionIds: string[]) =>
    venue?.sections.find(({ id }) => sectionIds.includes(id))?.id ?? sectionIds[0]!;
  return {
    name: setup.name,
    ...typeOf(setup),
    ...rulesOf(setup),
    ...timesFrom(setup, timezone),
    poster: setup.poster,
    video: setup.video,
    videoWords: setup.video?.words ?? '',
    about: setup.description ?? '',
    people: peopleFrom(setup),
    visit: visitFormOf(setup),
    venueId: setup.venueId,
    free: types.every(({ priceMinor }) => priceMinor === 0),
    tickets: Object.fromEntries(
      types.flatMap(({ name, priceMinor, sectionIds }) =>
        sectionIds.map((id) => [id, { name, price: minorToPrice(priceMinor) }]),
      ),
    ),
    places: Object.fromEntries(
      setup.sectionLimits.map(({ sectionId, places }) => [sectionId, String(places)]),
    ),
    batches: Object.fromEntries(
      types
        .filter(({ batches }) => batches.length > 0)
        .map(({ batches, sectionIds }) => [firstOf(sectionIds), rowsFrom(batches, timezone)]),
    ),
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

/**
 * The places that a date leaves for a pass, by section. Null when it leaves none somewhere: whoever has a pass comes on every date, so a place
 * is sold with one of the two. Seats are always sold by date, because an event sells all seats of a section or none.
 */
export const leftForPass = (setup: Setup, venue: Venue): Record<string, string> | null => {
  const sold = new Map(setup.sectionLimits.map(({ sectionId, places }) => [sectionId, places]));
  const left = venue.sections.map(({ id, capacity }): [string, number] => [
    id,
    capacity - (sold.get(id) ?? capacity),
  ]);
  return left.some(([, places]) => places === 0)
    ? null
    : Object.fromEntries(left.map(([id, places]) => [id, String(places)]));
};

/** A ticket for all dates of a series, to begin with: like one of its dates, from the first to the last, with the places those leave and without a price. */
export const passOf = (
  setup: Setup,
  venue: Venue | null,
  dates: Pick<Setup, 'startsAt' | 'endsAt'>[],
): EventForm => {
  const timezone = zoneOf(venue);
  const like = fromSetup(setup, venue);
  const [first, last] = [dates[0] ?? setup, dates.at(-1) ?? setup];
  const ends = last.endsAt ? wallClock(last.endsAt, timezone).time : null;
  const [firstDay, lastDay] = [
    wallClock(first.startsAt, timezone),
    wallClock(last.startsAt, timezone),
  ];
  return {
    ...like,
    ...NO_TIMES,
    ...firstDay,
    shape: lastDay.date > firstDay.date ? TIMES_SHAPE.SEVERAL_DAYS : TIMES_SHAPE.ONE_DATE,
    lastDay: lastDay.date > firstDay.date ? lastDay.date : null,
    endTime: ends,
    name: `Season pass: ${setup.name}`.slice(0, MAX_EVENT_NAME),
    tickets: Object.fromEntries(
      Object.entries(like.tickets).map(([id, { name }]) => [id, { name, price: '' }]),
    ),
    places: (venue && leftForPass(setup, venue)) ?? {},
    // Those of a date cost what a date costs
    batches: {},
    // The page of the dates shows it, and Explore shows those
    onExplore: false,
  };
};

/** Another event like this one: its words, prices, rules and times of day, and every day to be chosen, those of its batches too. */
export const copyOf = (setup: Setup, venue: Venue | null): EventForm => {
  const same = fromSetup(setup, venue);
  const batches = Object.fromEntries(
    Object.entries(same.batches).map(([id, rows]) => [
      id,
      rows.map((row) => ({ ...row, opensDate: null, endsDate: null })),
    ]),
  );
  return { ...same, batches, date: null, lastDay: null, opensDate: null, salesEndDate: null };
};

/** A draft that was deleted, for the API to make once more just as it was. */
export const sameAgain = (setup: Setup): EventBody & { category?: EventCategory } => {
  const {
    venueId,
    name,
    allAges,
    languages,
    startsAt,
    endIsGuess,
    holdTtlSeconds,
    maxTicketsPerHold,
    waitingRoom,
    onExplore,
    sectionLimits,
    type,
    suggestedType,
  } = setup;
  const { level, included, notIncluded, bring, weather, openingHours, setting, forChildren } =
    setup;
  return {
    venueId,
    name,
    allAges,
    languages,
    startsAt,
    endIsGuess,
    holdTtlSeconds,
    maxTicketsPerHold,
    waitingRoom,
    onExplore,
    sectionLimits,
    level,
    included,
    notIncluded,
    bring,
    weather,
    openingHours,
    setting,
    forChildren,
    ...(type === null && suggestedType === null
      ? { category: setup.category }
      : { type: type ?? undefined, suggestedType: suggestedType ?? undefined }),
    posterId: setup.poster?.id ?? null,
    videoId: setup.video?.id ?? null,
    videoWords: setup.video?.words ?? null,
    description: setup.description ?? undefined,
    minAge: setup.minAge ?? undefined,
    terms: setup.terms ?? undefined,
    endsAt: setup.endsAt ?? undefined,
    doorsAt: setup.doorsAt ?? undefined,
    salesOpenAt: setup.salesOpenAt ?? undefined,
    salesEndAt: setup.salesEndAt ?? undefined,
    maxTicketsPerPerson: setup.maxTicketsPerPerson ?? undefined,
    ticketTypes: setup.ticketTypes.map(({ id: _id, ...type }) => type),
    ...peopleBody(peopleFrom(setup)),
  };
};
