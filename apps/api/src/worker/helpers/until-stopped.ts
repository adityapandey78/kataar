import { setTimeout as sleep } from 'node:timers/promises';
import type { Logger } from '@nestjs/common';
import { describeError } from '@/common/errors/describe-error.js';

const RETRY_MS = 2_000;

/** Waits, or returns at once when `signal` stops the worker. */
export const pause = (ms: number, signal: AbortSignal): Promise<void> =>
  sleep(ms, undefined, { signal }).catch(() => undefined);

/** Runs `work` again and again until the worker stops; an outage (Kafka, Postgres) only delays the next run. */
export const untilStopped = async (
  signal: AbortSignal,
  logger: Logger,
  work: () => Promise<void>,
): Promise<void> => {
  while (!signal.aborted) {
    await retryUntilDone(signal, logger, work);
  }
};

/** Runs `work` until it succeeds once, or the worker stops. */
export const retryUntilDone = async (
  signal: AbortSignal,
  logger: Logger,
  work: () => Promise<void>,
): Promise<void> => {
  while (!signal.aborted) {
    try {
      return await work();
    } catch (error) {
      logger.error(`Failed, trying again: ${describeError(error)}`);
      await pause(RETRY_MS, signal);
    }
  }
};
