import { Redis } from 'ioredis';
import { Pool } from 'pg';
import { roomKeys, ROOMS_KEY } from '@kataar/shared';

/**
 * The local database as its owner, for what no route does: moving demo data into the past. Lives here because `pg` and
 * `ioredis` are the API's dependencies. Plain Node runs it, like the fake providers.
 */
export const openLocalDatabase = (): Pool => {
  const url = process.env.DATABASE_OWNER_URL ?? '';
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
    throw new Error('The demo only writes to a database on this machine');
  }
  return new Pool({ connectionString: url, max: 2 });
};

const openLocalValkey = (): Redis => {
  const url = process.env.VALKEY_URL ?? '';
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
    throw new Error('The demo only writes to a Valkey on this machine');
  }
  return new Redis(url);
};

/** Empties an event's waiting room, so that it can open once more. */
export const emptyRoom = async (eventId: string): Promise<void> => {
  const valkey = openLocalValkey();
  await valkey.hdel(ROOMS_KEY, eventId);
  await valkey.del(Object.values(roomKeys(eventId)));
  await valkey.quit();
};

/** One account may solve ten checks a minute. A made-up buyer goes to more events than that. */
export const forgetSolvedChecks = async (): Promise<void> => {
  const valkey = openLocalValkey();
  const keys = await valkey.keys('ratelimit:check:*');
  if (keys.length > 0) {
    await valkey.del(keys);
  }
  await valkey.quit();
};
