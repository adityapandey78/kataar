import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from '@/common/db/schema/index.js';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Injection tokens. */
export const PG_POOL = Symbol('PG_POOL');
export const DB = Symbol('DB');
/** The same database over a few connections of its own, for what anyone may ask without signing in. */
export const PUBLIC_POOL = Symbol('PUBLIC_POOL');
export const PUBLIC_DB = Symbol('PUBLIC_DB');
/** And for reports, which read a lot at once. */
export const REPORT_POOL = Symbol('REPORT_POOL');
export const REPORT_DB = Symbol('REPORT_DB');

/** The single row an `insert … returning` produced. */
export const oneRow = <T>(rows: T[]): T => {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('Expected the statement to return one row');
  }
  return row;
};
