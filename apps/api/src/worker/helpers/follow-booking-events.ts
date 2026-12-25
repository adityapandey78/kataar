import { setTimeout as sleep } from 'node:timers/promises';
import type { Logger } from '@nestjs/common';
import { Consumer, stringDeserializers } from '@platformatic/kafka';
import { describeError } from '@/common/errors/describe-error.js';
import {
  BOOKING_EVENTS_TOPIC,
  type DomainEvent,
  domainEventSchema,
} from '@/common/events/domain-events.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';

const RETRY_MS = { first: 500, max: 30_000 };
const COMMIT_WAIT_MS = 5_000;

interface Follower {
  /** Each name reads every event for itself. */
  name: string;
  brokers: string[];
  logger: Logger;
  signal: AbortSignal;
  /** Called again, with one more try, for as long as it throws: every later event waits, so throw only for an outage. */
  handle(event: DomainEvent, tries: number): Promise<void>;
}

/** Hands every booking event to `handle` at least once, in the order of each booking, until the worker stops. */
export const followBookingEvents = (follower: Follower): Promise<void> =>
  untilStopped(follower.signal, follower.logger, () => consume(follower));

const consume = async (follower: Follower): Promise<void> => {
  const { name, brokers, logger, signal } = follower;
  const consumer = new Consumer({
    groupId: `kataar-${name}`,
    clientId: `kataar-${name}`,
    bootstrapBrokers: brokers,
    deserializers: stringDeserializers,
  });
  try {
    // A group with no history starts at the oldest event, so nothing sold before its first start is skipped.
    const stream = await consumer.consume({
      topics: [BOOKING_EVENTS_TOPIC],
      mode: 'committed',
      fallbackMode: 'earliest',
      autocommit: false,
    });
    const stop = () => void stream.close();
    // The client reports a lost group membership only here. Closing the stream makes `untilStopped` join again.
    consumer.on('error', (error: unknown) => {
      logger.error(`Kafka consumer failed: ${describeError(error)}`);
      stop();
    });
    signal.addEventListener('abort', stop, { once: true });
    if (signal.aborted) {
      stop();
    }
    try {
      for await (const message of stream) {
        const finished = await handleUntilDone(message.value, follower);
        if (!finished) {
          break;
        } // shutting down: not committed, so the next worker gets it
        // While the group is rebalancing at shutdown a commit may never answer. Uncommitted events are only repeated.
        await Promise.race([message.commit(), sleep(COMMIT_WAIT_MS, undefined, { ref: false })]);
      }
    } finally {
      signal.removeEventListener('abort', stop);
    }
  } finally {
    await consumer.close(true);
  }
};

/** False when stopped before the event was handled. */
const handleUntilDone = async (
  value: string | undefined,
  { logger, signal, handle }: Follower,
): Promise<boolean> => {
  const parsed = domainEventSchema.safeParse(parseJson(value));
  if (!parsed.success) {
    logger.error('Skipped a message that is not a booking event');
    return true;
  }
  let tries = 0;
  for (
    let delayMs = RETRY_MS.first;
    !signal.aborted;
    delayMs = Math.min(delayMs * 2, RETRY_MS.max)
  ) {
    tries++;
    try {
      await handle(parsed.data, tries);
      return true;
    } catch (error) {
      logger.warn(`Event ${parsed.data.id} failed, trying again: ${describeError(error)}`);
      await pause(delayMs, signal);
    }
  }
  return false;
};

const parseJson = (value: string | undefined): unknown => {
  try {
    return JSON.parse(value ?? '');
  } catch {
    return undefined;
  }
};
