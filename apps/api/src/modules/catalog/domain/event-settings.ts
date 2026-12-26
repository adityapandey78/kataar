import { EVENT_ERROR, MAX_TICKETS_PER_HOLD } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { EventSettings } from '@/modules/catalog/types/domain.js';

const DEFAULT_SETTINGS: EventSettings = {
  holdTtlSeconds: 480,
  maxTicketsPerHold: 10,
  maxTicketsPerPerson: null,
};
const HOLD_TTL = { min: 60, max: 3600 };
const MAX_TICKETS = { min: 1, max: MAX_TICKETS_PER_HOLD };

export const validateEventSettings = (input: Partial<EventSettings>): EventSettings => {
  // Not as defaults of the parameter: a client may also send null for what it leaves open
  const holdTtlSeconds = input.holdTtlSeconds ?? DEFAULT_SETTINGS.holdTtlSeconds;
  const maxTicketsPerHold = input.maxTicketsPerHold ?? DEFAULT_SETTINGS.maxTicketsPerHold;
  const maxTicketsPerPerson = input.maxTicketsPerPerson ?? DEFAULT_SETTINGS.maxTicketsPerPerson;
  if (!isWholeNumberWithin(holdTtlSeconds, HOLD_TTL)) {
    throw new DomainError(
      EVENT_ERROR.INVALID_HOLD_TTL,
      `Holds last ${HOLD_TTL.min} to ${HOLD_TTL.max} seconds`,
    );
  }
  if (!isWholeNumberWithin(maxTicketsPerHold, MAX_TICKETS)) {
    throw new DomainError(
      EVENT_ERROR.INVALID_MAX_TICKETS,
      `A hold allows ${MAX_TICKETS.min} to ${MAX_TICKETS.max} tickets`,
    );
  }
  // Below one order, the seat picker would offer more than a person may have
  const perPerson = { min: maxTicketsPerHold, max: MAX_TICKETS.max };
  if (maxTicketsPerPerson !== null && !isWholeNumberWithin(maxTicketsPerPerson, perPerson)) {
    throw new DomainError(
      EVENT_ERROR.INVALID_PERSON_LIMIT,
      `The limit per person is ${maxTicketsPerHold} to ${MAX_TICKETS.max} tickets, because one order can have ${maxTicketsPerHold}`,
    );
  }
  return { holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson };
};

const isWholeNumberWithin = (value: number, { min, max }: { min: number; max: number }): boolean =>
  Number.isInteger(value) && value >= min && value <= max;
