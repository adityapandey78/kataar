import {
  endOf,
  EVENT_ERROR,
  EVENT_STATUS,
  type EventStatus,
  HOUR_MS,
  SHOW_OVER_AFTER_HOURS,
} from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';

export const nextStatusOnPublish = (status: EventStatus): EventStatus => {
  if (status !== EVENT_STATUS.DRAFT) {
    throw new ConflictError(EVENT_ERROR.NOT_DRAFT, 'This event is already published.');
  }
  return EVENT_STATUS.ON_SALE;
};

/** Someone may have bought at the date and prices of an event that has been on sale. */
export const assertIsDraft = (status: EventStatus): void => {
  if (status !== EVENT_STATUS.DRAFT) {
    throw new ConflictError(
      EVENT_ERROR.NOT_DRAFT,
      'This event is no longer a draft, so this cannot be changed.',
    );
  }
};

/** Only what has been published has sales to close or open again. */
export const assertPublished = (status: EventStatus): void => {
  if (status === EVENT_STATUS.DRAFT) {
    throw new ConflictError(
      EVENT_ERROR.NOT_PUBLISHED,
      'This event is still a draft, so it has no sales yet',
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
  if (status !== EVENT_STATUS.DRAFT || publishedAt !== null) {
    throw new ConflictError(
      EVENT_ERROR.WAS_ON_SALE,
      'This event has been on sale, so it cannot be deleted. You can close its sales or cancel it.',
    );
  }
};

/** Only Kataar opens again what it has stopped. */
export const assertNotStopped = (stoppedBecause: string | null): void => {
  if (stoppedBecause !== null) {
    throw new ConflictError(
      EVENT_ERROR.STOPPED,
      'Kataar has stopped the sales of this event. Answer the email you got about it, and we open them again once it is settled.',
    );
  }
};

/** Otherwise whoever is stopped sells a copy of the event a minute later. `stoppedName` is any stopped event of the same organizer. */
export const assertNoOtherStopped = (stoppedName: string | null): void => {
  if (stoppedName !== null) {
    throw new ConflictError(
      EVENT_ERROR.OTHER_STOPPED,
      `Kataar has stopped the sales of ${stoppedName}. Until that is settled, nothing else can go on sale. Answer the email you got about it.`,
    );
  }
};

/** Everybody has been told that it is off, and has their money back. */
export const assertNotCancelled = (cancelledAt: Date | null): void => {
  if (cancelledAt !== null) {
    throw new ConflictError(
      EVENT_ERROR.CANCELLED,
      'This event is cancelled, and that cannot be undone.',
    );
  }
};

/** What has taken place is not called off. Its money is paid out two days after the end, so none of it has left by then. */
export const assertNotOver = (event: { startsAt: Date; endsAt: Date | null }, now: Date): void => {
  const overAtMs = endOf(event).getTime() + SHOW_OVER_AFTER_HOURS * HOUR_MS;
  if (now.getTime() >= overAtMs) {
    throw new ConflictError(
      EVENT_ERROR.OVER,
      'This event is over, so it cannot be cancelled. You can refund its orders one by one.',
    );
  }
};

/** `seenVersion` is the one someone acts on. Without it they accept whatever is there. */
export const assertIsLatestVersion = (version: string, seenVersion: string | undefined): void => {
  if (seenVersion !== undefined && seenVersion !== version) {
    throw new ConflictError(
      EVENT_ERROR.CHANGED,
      'Someone changed this event after you opened it. Open it again to see it as it is now.',
    );
  }
};
