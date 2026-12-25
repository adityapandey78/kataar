import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { PgTransactionConfig } from 'drizzle-orm/pg-core';
import { BUSY_ERROR } from '@kataar/shared';
import { DB, PUBLIC_DB, REPORT_DB } from '@/common/db/db.js';
import { ConflictError, UnavailableError } from '@/common/errors/domain-error.js';
import type { Db, Tx } from '@/common/types/db.js';

/** Postgres codes for "this transaction lost a race and was rolled back": deadlock, serialization failure, lock timeout. */
const LOST_RACE_CODES = new Set(['40P01', '40001', '55P03']);

/** True when Postgres rolled the transaction back only because of a race, so the same request can simply be retried. */
export const isLostRace = (error: unknown) =>
  someCause(error, (cause) => 'code' in cause && LOST_RACE_CODES.has(String(cause.code)));

const STATEMENT_TIMEOUT = '57014';
/** The driver gives this one no code. */
const NO_FREE_CONNECTION = 'timeout exceeded when trying to connect';
/** No connection became free in time, or a query took too long. */
const isCrowded = (error: unknown) =>
  someCause(
    error,
    (cause) =>
      ('code' in cause && cause.code === STATEMENT_TIMEOUT) || cause.message === NO_FREE_CONNECTION,
  );

const someCause = (error: unknown, fits: (cause: Error) => boolean): boolean => {
  for (let current = error; current instanceof Error; current = current.cause) {
    if (fits(current)) {
      return true;
    }
  }
  return false;
};

const inTenant = <T>(
  db: Db,
  orgId: string,
  fn: (tx: Tx) => Promise<T>,
  config?: PgTransactionConfig,
): Promise<T> =>
  db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
    return fn(tx);
  }, config);

@Injectable()
export class TenantDb {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(PUBLIC_DB) private readonly publicDb: Db,
    @Inject(REPORT_DB) private readonly reportDb: Db,
  ) {}

  /**
   * Runs `fn` in a transaction scoped to one organization. Row-level security policies read
   * `app.org_id`, so queries inside can only see and write that org's rows. The setting is
   * transaction-local and disappears on commit or rollback, so pooled connections never leak it.
   */
  async withTenant<T>(orgId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await inTenant(this.db, orgId, fn);
    } catch (error) {
      if (isLostRace(error)) {
        throw new ConflictError(
          BUSY_ERROR.RETRY,
          'Nothing was changed, because somebody else was changing it at the same moment. Try again.',
        );
      }
      throw error;
    }
  }

  /** `withTenant` for reading a lot: read-only and over connections of its own, so reports never keep a sale waiting. */
  async forReport<T>(orgId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await inTenant(this.reportDb, orgId, fn, { accessMode: 'read only' });
    } catch (error) {
      if (isCrowded(error)) {
        throw new UnavailableError(
          BUSY_ERROR.REPORTS,
          'Too many reports are being made at once. Try again in a moment.',
        );
      }
      throw error;
    }
  }

  /**
   * Runs `fn` in a transaction that sees one buyer's own rows across organizations, in the few tables that allow it
   * (`buyerReads`), and may change what belongs to them alone (`personOwns`). Use it to find the organizations; read the rest inside `withTenant`.
   */
  asBuyer<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
      return fn(tx);
    });
  }

  /** For Kataar's own commands, never for a request: a read-only transaction that sees what waits for somebody here, in every organization (`operatorReads`). */
  asOperator<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(
      async (tx) => {
        await tx.execute(sql`select set_config('app.audience', 'operator', true)`);
        return fn(tx);
      },
      { accessMode: 'read only' },
    );
  }

  /**
   * Runs `fn` in a transaction that sees and changes what people have asked Kataar for (`kataarServes`), together with one organization's rows
   * when `orgId` is given. For the worker, for a link from a mail, and to count: who they are is nothing an organizer may read.
   */
  asKataar<T>(orgId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('app.audience', 'kataar', true), set_config('app.org_id', ${orgId ?? ''}, true)`,
      );
      return fn(tx);
    });
  }

  /** Runs `fn` in a read-only transaction that sees published events of every store, their venues and prices (`publicReads`), and nothing else. */
  async asPublic<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.publicDb.transaction(
        async (tx) => {
          await tx.execute(sql`select set_config('app.audience', 'public', true)`);
          return fn(tx);
        },
        { accessMode: 'read only' },
      );
    } catch (error) {
      if (isCrowded(error)) {
        throw new UnavailableError(
          BUSY_ERROR.TOO_MANY,
          'Kataar is very busy right now. Try again in a few seconds.',
        );
      }
      throw error;
    }
  }
}
