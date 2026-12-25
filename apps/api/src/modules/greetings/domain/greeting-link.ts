import { createHash, randomBytes } from 'node:crypto';
import {
  endOf,
  EVENT_ERROR,
  GREETING_DAYS,
  GREETING_ERROR,
  MEDIA_FILE_STATUS,
  type MediaFileStatus,
  VIDEO_PROBLEM,
} from '@kataar/shared';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';

export const LINK_MS = GREETING_DAYS * 24 * 60 * 60 * 1000;
/** Files that were asked for through one link, whether they came or not. */
const MAX_TRIES = 10;

const ORG_BYTES = 16;
const SECRET_BYTES = 32;
const SHAPE = /^[A-Za-z0-9_-]{64}$/;

/** The organization it belongs to, so that it can be looked up as that organization, and then a secret that nobody guesses. */
export const tokenFor = (orgId: string): string =>
  Buffer.concat([
    Buffer.from(orgId.replaceAll('-', ''), 'hex'),
    randomBytes(SECRET_BYTES),
  ]).toString('base64url');

/** Says nothing about whether the token is good. Null: it cannot be one of ours. */
export const orgOfToken = (token: string): string | null => {
  if (!SHAPE.test(token)) {
    return null;
  }
  const hex = Buffer.from(token, 'base64url').toString('hex', 0, ORG_BYTES);
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
};

/** The token is as random as a key, so a plain hash is enough: there is nothing to guess. */
export const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

export const linkOf = (web: string, token: string): string => `${web}/greeting/${token}`;

/**
 * A link is good for one video. After one that we cannot use there may be another, but not after one that nobody could prepare in
 * time: with ten of those, one link would keep the worker from everybody else for hours.
 */
export const usesLinkUp = (
  file: { status: MediaFileStatus; problem: string | null } | null,
): boolean => {
  switch (file?.status) {
    case undefined:
    case MEDIA_FILE_STATUS.WAITING:
    case MEDIA_FILE_STATUS.REMOVED:
      return false;
    case MEDIA_FILE_STATUS.CHECKING:
    case MEDIA_FILE_STATUS.READY:
      return true;
    case MEDIA_FILE_STATUS.REFUSED:
      return file.problem === VIDEO_PROBLEM.TOO_SLOW;
  }
};

interface GreetedEvent {
  startsAt: Date;
  endsAt: Date | null;
  cancelledAt: Date | null;
  /** By Kataar. */
  stoppedBecause: string | null;
}

/** Whether performers can still send something for it. A draft takes greetings too: they are there when it goes on sale. */
export const assertTakesGreetings = (event: GreetedEvent, now: Date): void => {
  if (event.cancelledAt !== null) {
    throw new DomainError(
      GREETING_ERROR.EVENT_OFF,
      'This event is cancelled, so it takes no greetings.',
    );
  }
  if (event.stoppedBecause !== null) {
    throw new DomainError(
      GREETING_ERROR.EVENT_OFF,
      'This event does not take greetings right now.',
    );
  }
  if (endOf(event) <= now) {
    throw new DomainError(
      GREETING_ERROR.EVENT_OVER,
      'This event is over, so it takes no more greetings.',
    );
  }
};

/** Like everything else that a cancelled event says. Deleting one stays possible: whoever sent it may ask for that at any time. */
export const assertCanChangeGreeting = ({
  cancelledAt,
}: Pick<GreetedEvent, 'cancelledAt'>): void => {
  if (cancelledAt !== null) {
    throw new ConflictError(
      EVENT_ERROR.CANCELLED,
      'This event is cancelled, so its greetings stay as they are. You can still delete one.',
    );
  }
};

export const assertLinkWorks = (
  { linkExpiresAt, tries }: { linkExpiresAt: Date; tries: number },
  event: GreetedEvent,
  now: Date,
): void => {
  assertTakesGreetings(event, now);
  if (linkExpiresAt <= now) {
    throw new DomainError(
      GREETING_ERROR.LINK_EXPIRED,
      'This link has run out. Ask the organizer for a new one.',
    );
  }
  if (tries >= MAX_TRIES) {
    throw new DomainError(
      GREETING_ERROR.TOO_MANY_TRIES,
      'Too many videos were sent through this link. Ask the organizer for a new one.',
    );
  }
};
