import { DBOS } from '@dbos-inc/dbos-sdk';
import { MINUTE_MS } from '@kataar/shared';

/** Wait between rounds of retries while a provider or the database is down. */
export const RETRY_ROUND_MS = 15 * MINUTE_MS;

/** About 15 seconds. */
export const QUICK_RETRIES = {
  retriesAllowed: true,
  maxAttempts: 5,
  intervalSeconds: 1,
  backoffRate: 2,
};

/**
 * Runs a workflow step until it works: a few quick retries, then a durable wait and another round. For money
 * that must arrive: a workflow that ended in an error is never run again, because its id is used up.
 */
export const untilDone = async <T>(name: string, step: () => Promise<T>): Promise<T> => {
  for (;;) {
    try {
      return await DBOS.runStep(step, { name, ...QUICK_RETRIES });
    } catch {
      await DBOS.sleep(RETRY_ROUND_MS);
    }
  }
};
