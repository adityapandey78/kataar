import { Pool } from 'pg';

/**
 * The local database as its owner, for what no route does: moving demo data into the past. Lives here because `pg` is
 * the API's dependency. Plain Node runs it, like the fake providers.
 */
export function openLocalDatabase(): Pool {
  const url = process.env.DATABASE_OWNER_URL ?? '';
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('The demo only writes to a database on this machine');
  return new Pool({ connectionString: url, max: 2 });
}
