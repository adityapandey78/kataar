import { DAY_MS, HOUR_MS, WEBHOOK_RETRY_DAYS } from '@kataar/shared';

const FIRST_WAIT_MS = 5_000;
const LONGEST_WAIT_MS = 12 * HOUR_MS;
const GIVE_UP_AFTER_MS = WEBHOOK_RETRY_DAYS * DAY_MS;
/** Spread over this part of the wait, so messages that failed together do not all come back together. */
const JITTER = 0.2;

/**
 * When to try again after `tries` failures: after 5 seconds, then four times longer each time, up to twice a day. The
 * last try is three days after the message was made. Null when that has been.
 */
export const nextTryAt = ({
  tries,
  createdAt,
  now,
  random,
}: {
  tries: number;
  createdAt: Date;
  now: Date;
  random: number;
}): Date | null => {
  const deadline = createdAt.getTime() + GIVE_UP_AFTER_MS;
  if (now.getTime() >= deadline) {
    return null;
  }
  const wait = Math.min(FIRST_WAIT_MS * 4 ** (tries - 1), LONGEST_WAIT_MS) * (1 + JITTER * random);
  return new Date(Math.min(now.getTime() + wait, deadline));
};
