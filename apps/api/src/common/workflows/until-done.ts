import { DBOS } from '@dbos-inc/dbos-sdk';

/** Wait between rounds of retries while a provider or the database is down. */
const RETRY_ROUND_MS = 15 * 60 * 1000;

/**
 * Runs a workflow step until it works: a few quick retries (about 15 s), then a durable wait and another round. For money
 * that must arrive: a workflow that ended in an error is never run again, because its id is used up.
 */
export async function untilDone<T>(name: string, step: () => Promise<T>): Promise<T> {
  for (;;) {
    try {
      return await DBOS.runStep(step, { name, retriesAllowed: true, maxAttempts: 5, intervalSeconds: 1, backoffRate: 2 });
    } catch {
      await DBOS.sleep(RETRY_ROUND_MS);
    }
  }
}
