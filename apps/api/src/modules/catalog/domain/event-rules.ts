import {
  categoryOfType,
  endOf,
  type EventCategory,
  type EventStatus,
  type EventType,
  MAX_EVENT_DAYS,
  MAX_TICKETS_PER_HOLD,
  salesEndOf,
  type SectionKind,
  SHOW_OVER_AFTER_HOURS,
} from '@kataar/shared';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';

export interface TicketTypeSpec {
  name: string;
  priceMinor: number;
  currency: string;
  sectionIds: string[];
}

export interface EventSettings {
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  /** Null: no limit. */
  maxTicketsPerPerson: number | null;
}

const DEFAULT_SETTINGS: EventSettings = {
  holdTtlSeconds: 480,
  maxTicketsPerHold: 10,
  maxTicketsPerPerson: null,
};
const HOLD_TTL = { min: 60, max: 3600 };
const MAX_TICKETS = { min: 1, max: MAX_TICKETS_PER_HOLD };

/** Every section of the venue must be sold under exactly one ticket type, and all prices share one currency. */
export const validateTicketTypes = (
  venueSectionIds: string[],
  ticketTypes: TicketTypeSpec[],
): void => {
  if (ticketTypes.length === 0) {
    throw new DomainError('event.no_ticket_types', 'An event needs at least one ticket type');
  }

  const seenNames = new Set<string>();
  for (const type of ticketTypes) {
    const name = type.name.trim().toLowerCase();
    if (seenNames.has(name)) {
      throw new DomainError(
        'event.duplicate_ticket_type',
        `Ticket type "${type.name.trim()}" appears twice`,
      );
    }
    seenNames.add(name);
    validatePrice(type);
  }
  if (new Set(ticketTypes.map((type) => type.currency)).size > 1) {
    throw new DomainError(
      'event.mixed_currencies',
      'All ticket types of an event use one currency',
    );
  }

  const venueSections = new Set(venueSectionIds);
  const pricedSections = new Set<string>();
  for (const sectionId of ticketTypes.flatMap((type) => type.sectionIds)) {
    if (!venueSections.has(sectionId)) {
      throw new DomainError(
        'event.unknown_section',
        `Section ${sectionId} is not part of this venue`,
        { sectionId },
      );
    }
    if (pricedSections.has(sectionId)) {
      throw new DomainError(
        'event.section_assigned_twice',
        `Section ${sectionId} has two ticket types`,
        { sectionId },
      );
    }
    pricedSections.add(sectionId);
  }

  const unpriced = venueSectionIds.filter((id) => !pricedSections.has(id));
  if (unpriced.length > 0) {
    throw new DomainError('event.section_unassigned', 'Every section needs a ticket type', {
      sectionIds: unpriced,
    });
  }
};

const validatePrice = (type: TicketTypeSpec): void => {
  if (!Number.isSafeInteger(type.priceMinor) || type.priceMinor < 0) {
    throw new DomainError(
      'event.invalid_price',
      `Ticket type "${type.name}" needs a whole, non-negative price in minor units`,
    );
  }
  if (!/^[A-Z]{3}$/.test(type.currency)) {
    throw new DomainError(
      'event.invalid_currency',
      `Ticket type "${type.name}" needs an ISO 4217 currency code`,
    );
  }
  if (type.sectionIds.length === 0) {
    throw new DomainError(
      'event.ticket_type_without_sections',
      `Ticket type "${type.name}" covers no sections`,
    );
  }
};

export interface SectionLimit {
  sectionId: string;
  places: number;
}

/** Where fewer places are sold than there are: the rest is for guests, or for whoever has a pass. `capacity` is what the event sells in all, or null for the whole venue. */
export const limited = (
  sections: { id: string; kind: SectionKind; capacity: number }[],
  asked: SectionLimit[],
): { limits: SectionLimit[]; capacity: number | null } => {
  if (new Set(asked.map(({ sectionId }) => sectionId)).size < asked.length) {
    throw new DomainError(
      'event.section_limited_twice',
      'One section has two limits. Send one for each.',
    );
  }
  const limits = asked.filter(({ sectionId, places }) => {
    const section = sections.find(({ id }) => id === sectionId);
    if (!section) {
      throw new DomainError(
        'event.unknown_section',
        `Section ${sectionId} is not part of this venue`,
        { sectionId },
      );
    }
    if (section.kind !== 'general_admission') {
      throw new DomainError(
        'event.limit_not_standing',
        'Seats are sold one by one, so only a standing section can sell fewer places than it has.',
      );
    }
    if (places > section.capacity) {
      throw new DomainError(
        'event.limit_too_high',
        `This section has ${section.capacity} places. Sell as many or fewer.`,
      );
    }
    return places < section.capacity;
  });
  if (limits.length === 0) {
    return { limits, capacity: null };
  }
  const places = new Map(limits.map((limit) => [limit.sectionId, limit.places]));
  return {
    limits,
    capacity: sections.reduce((sum, { id, capacity }) => sum + (places.get(id) ?? capacity), 0),
  };
};

interface Kind {
  type?: EventType;
  category?: EventCategory;
  suggestedType?: string;
}

/** What an event is and where it stands. The type decides the category. Without one, the category counts alone, as it did before there were types. */
export const classify = ({ type, category, suggestedType }: Kind) => {
  if (!type) {
    if (suggestedType && category && category !== 'other') {
      throw new DomainError(
        'event.wrong_category',
        'An event with a word of your own stands under no category. Leave the category out',
      );
    }
    return { type: null, category: category ?? 'other', suggestedType: suggestedType ?? null };
  }
  if (suggestedType) {
    throw new DomainError(
      'event.type_and_suggestion',
      'Send a type, or a word of your own when none fits, but not both',
    );
  }
  const own = categoryOfType(type);
  if (category && category !== own) {
    throw new DomainError(
      'event.wrong_category',
      `"${type}" stands under "${own}". Leave the category out: it follows from the type`,
    );
  }
  return { type, category: own, suggestedType: null };
};

/** Who may come, and whether that is all of them because somebody said so. */
export const agesOf = ({ minAge, allAges }: { minAge?: number | null; allAges?: boolean }) => {
  if (allAges && minAge) {
    throw new DomainError(
      'event.age_and_all_ages',
      'Send the youngest age, or that all ages may come, but not both',
    );
  }
  return { minAge: minAge ?? null, allAges: allAges ?? false };
};

export const validateEventSettings = (input: Partial<EventSettings>): EventSettings => {
  const settings: EventSettings = {
    holdTtlSeconds: input.holdTtlSeconds ?? DEFAULT_SETTINGS.holdTtlSeconds,
    maxTicketsPerHold: input.maxTicketsPerHold ?? DEFAULT_SETTINGS.maxTicketsPerHold,
    maxTicketsPerPerson: input.maxTicketsPerPerson ?? DEFAULT_SETTINGS.maxTicketsPerPerson,
  };
  if (
    !Number.isInteger(settings.holdTtlSeconds) ||
    settings.holdTtlSeconds < HOLD_TTL.min ||
    settings.holdTtlSeconds > HOLD_TTL.max
  ) {
    throw new DomainError(
      'event.invalid_hold_ttl',
      `Holds last ${HOLD_TTL.min} to ${HOLD_TTL.max} seconds`,
    );
  }
  if (
    !Number.isInteger(settings.maxTicketsPerHold) ||
    settings.maxTicketsPerHold < MAX_TICKETS.min ||
    settings.maxTicketsPerHold > MAX_TICKETS.max
  ) {
    throw new DomainError(
      'event.invalid_max_tickets',
      `A hold allows ${MAX_TICKETS.min} to ${MAX_TICKETS.max} tickets`,
    );
  }
  const { maxTicketsPerHold, maxTicketsPerPerson } = settings;
  // Below one order, the seat picker would offer more than a person may have
  if (
    maxTicketsPerPerson !== null &&
    (!Number.isInteger(maxTicketsPerPerson) ||
      maxTicketsPerPerson < maxTicketsPerHold ||
      maxTicketsPerPerson > MAX_TICKETS.max)
  ) {
    throw new DomainError(
      'event.invalid_person_limit',
      `The limit per person is ${maxTicketsPerHold} to ${MAX_TICKETS.max} tickets, because one order can have ${maxTicketsPerHold}`,
    );
  }
  return settings;
};

export const nextStatusOnPublish = (status: EventStatus): EventStatus => {
  if (status !== 'draft') {
    throw new ConflictError('event.not_draft', 'This event is already published.');
  }
  return 'on_sale';
};

/** Only what has been published has sales to close or open again. */
export const assertPublished = (status: EventStatus): void => {
  if (status === 'draft') {
    throw new ConflictError(
      'event.not_published',
      'This event is still a draft, so it has no sales yet',
    );
  }
};

/** Only Kataar opens again what it has stopped. */
export const assertNotStopped = (stoppedBecause: string | null): void => {
  if (stoppedBecause !== null) {
    throw new ConflictError(
      'event.stopped',
      'Kataar has stopped the sales of this event. Answer the email you got about it, and we open them again once it is settled.',
    );
  }
};

/** Everybody has been told that it is off, and has their money back. */
export const assertNotCancelled = (cancelledAt: Date | null): void => {
  if (cancelledAt !== null) {
    throw new ConflictError(
      'event.cancelled',
      'This event is cancelled, and that cannot be undone.',
    );
  }
};

/** What has taken place is not called off. Its money is paid out two days after the end, so none of it has left by then. */
export const assertNotOver = (event: { startsAt: Date; endsAt: Date | null }, now: Date): void => {
  if (now.getTime() >= endOf(event).getTime() + SHOW_OVER_AFTER_HOURS * HOUR_MS) {
    throw new ConflictError(
      'event.over',
      'This event is over, so it cannot be cancelled. You can refund its orders one by one.',
    );
  }
};

/** `name` is one of the same organizer. Otherwise whoever is stopped sells a copy of the event a minute later. */
export const assertNoneStopped = (name: string | null): void => {
  if (name !== null) {
    throw new ConflictError(
      'event.other_stopped',
      `Kataar has stopped the sales of ${name}. Until that is settled, nothing else can go on sale. Answer the email you got about it.`,
    );
  }
};

/** Someone may have bought at the date and prices of an event that has been on sale. */
export const assertCanChange = (status: EventStatus): void => {
  if (status !== 'draft') {
    throw new ConflictError(
      'event.not_draft',
      'This event is no longer a draft, so this cannot be changed.',
    );
  }
};

/** Buyers have seen the others, and may have their address or a ticket. */
export const assertNeverOnSale = ({
  status,
  publishedAt,
}: {
  status: EventStatus;
  publishedAt: Date | null;
}): void => {
  if (status !== 'draft' || publishedAt !== null) {
    throw new ConflictError(
      'event.was_on_sale',
      'This event has been on sale, so it cannot be deleted. You can close its sales or cancel it.',
    );
  }
};

/** `seen` is the version someone acts on. Without one they accept whatever is there. */
export const assertUnchanged = (version: string, seen: string | undefined): void => {
  if (seen !== undefined && seen !== version) {
    throw new ConflictError(
      'event.changed',
      'Someone changed this event after you opened it. Open it again to see it as it is now.',
    );
  }
};

export interface EventTimes {
  startsAt: Date;
  /** Null, like the others: it does not say. */
  endsAt: Date | null;
  doorsAt: Date | null;
  salesOpenAt: Date | null;
  salesEndAt: Date | null;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** No evening is guessed to be longer. */
const LONGEST_GUESS_HOURS = 6;

/** In this order: sales open, doors, start, end. Sales end at any time after they open, up to the end. */
export const assertTimesFit = (event: EventTimes): void => {
  const { startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt } = event;
  if (endsAt && endsAt <= startsAt) {
    throw new DomainError(
      'event.ends_before_start',
      'The event ends before it starts. Check the end.',
    );
  }
  if (endsAt && endsAt.getTime() - startsAt.getTime() > MAX_EVENT_DAYS * DAY_MS) {
    throw new DomainError('event.too_long', 'An event lasts a year at most. Check the end.');
  }
  if (doorsAt && (doorsAt > startsAt || startsAt.getTime() - doorsAt.getTime() > DAY_MS)) {
    throw new DomainError(
      'event.invalid_doors',
      'Doors open before the start, and at most a day before.',
    );
  }
  if (salesOpenAt && salesOpenAt >= startsAt) {
    throw new DomainError(
      'event.sales_open_after_start',
      'Sales would open after the event starts. Choose an earlier time.',
    );
  }
  if (salesEndAt && salesEndAt > endOf(event)) {
    throw new DomainError(
      'event.sales_end_after_event',
      'Sales would go on after the event. Choose an earlier time for their end.',
    );
  }
  if (salesOpenAt && salesEndAt && salesEndAt <= salesOpenAt) {
    throw new DomainError('event.sales_end_before_opening', 'Sales would end before they open.');
  }
};

/** A guess can still move once tickets are sold, and the money leaves two days after the end. So nobody calls the end of a festival a guess, sells, and brings its payout forward. */
export const assertGuessFits = ({
  startsAt,
  endsAt,
}: Pick<EventTimes, 'startsAt' | 'endsAt'>): void => {
  if (endsAt && endsAt.getTime() - startsAt.getTime() > LONGEST_GUESS_HOURS * HOUR_MS) {
    throw new DomainError(
      'event.guess_too_long',
      `An end that is only a guess is ${LONGEST_GUESS_HOURS} hours after the start at most. Leave endIsGuess out: you have said when it ends.`,
    );
  }
};

type End = Pick<EventTimes, 'endsAt' | 'startsAt'> & { endIsGuess: boolean };

export const isEndOpen = ({ endsAt, endIsGuess, startsAt }: End, now: Date): boolean =>
  startsAt > now && (endsAt === null || endIsGuess);

/** Buyers plan their way home by the end. It moves once: when somebody puts right what a form has guessed, or says it for the first time. */
export const assertEndIsOpen = (event: End, now: Date): void => {
  if (event.startsAt <= now) {
    throw new ConflictError(
      'event.has_started',
      'The event has started, so its end stays as it is.',
    );
  }
  if (!isEndOpen(event, now)) {
    throw new ConflictError(
      'event.end_is_said',
      'Buyers have been told when this event ends, so that stays as it is.',
    );
  }
};

/** Until sales open nobody has bought, so their time can still move. */
export const assertNotOpened = (salesOpenAt: Date | null, now: Date): void => {
  if (!salesOpenAt || salesOpenAt.getTime() <= now.getTime()) {
    throw new ConflictError(
      'event.sales_opened',
      'Sales have already opened. To stop them, close sales.',
    );
  }
};

export const assertOpensInFuture = (salesOpenAt: Date, now: Date): void => {
  if (salesOpenAt.getTime() <= now.getTime()) {
    throw new DomainError(
      'event.sales_open_in_past',
      'That time has passed. Choose a later one, or open sales now.',
    );
  }
};

/** What is put on sale has not started, and somebody can still buy it. */
export const assertStillToCome = (
  event: Pick<EventTimes, 'startsAt' | 'salesEndAt'>,
  now: Date,
): void => {
  if (event.startsAt <= now) {
    throw new DomainError('event.starts_in_past', 'The start time has passed. Choose a later one.');
  }
  if (salesEndOf(event) <= now) {
    throw new DomainError(
      'event.sales_end_in_past',
      'The time when sales end has passed. Choose a later one.',
    );
  }
};
