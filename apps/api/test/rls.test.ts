import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import type { Db, Tx } from '@/common/db/db.js';
import * as schema from '@/common/db/schema/index.js';
import {
  auditEvents,
  batchBuckets,
  eventPeople,
  events,
  holdBatches,
  holds,
  idempotencyKeys,
  paymentRoutes,
  savedEvents,
  ticketBatches,
  ticketTypes,
  ticketWaits,
  venues,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ownerQuery, seedOrganizations } from '@test/support.js';

const event = (orgId: string, action: string) => ({ orgId, actorType: 'system' as const, action });
const key = (orgId: string) => ({
  orgId,
  key: 'same-key',
  requestHash: 'h',
  state: 'in_progress' as const,
});

const takesTooLong = (tx: Tx) =>
  tx.execute(sql`set local statement_timeout = 20`).then(() => tx.execute(sql`select pg_sleep(1)`));

const insertShow = async (orgId: string, status: string) => {
  const [venue] = await ownerQuery<{ id: string }>(
    "insert into venues (org_id, name, timezone, capacity) values ($1, 'V', 'UTC', 1) returning id",
    [orgId],
  );
  const [created] = await ownerQuery<{ id: string }>(
    "insert into events (org_id, venue_id, name, starts_at, status, hold_ttl_seconds, max_tickets_per_hold) values ($1, $2, 'E', now(), $3, 60, 1) returning id",
    [orgId, venue?.id, status],
  );
  const [type] = await ownerQuery<{ id: string }>(
    "insert into ticket_types (org_id, event_id, name, price_minor, currency) values ($1, $2, 'T', 0, 'INR') returning id",
    [orgId, created?.id],
  );
  const [batch] = await ownerQuery<{ id: string }>(
    "insert into ticket_batches (org_id, event_id, ticket_type_id, position, name, price_minor, quantity) values ($1, $2, $3, 0, 'B', 0, 1) returning id",
    [orgId, created?.id, type?.id],
  );
  await ownerQuery(
    'insert into batch_buckets (org_id, event_id, batch_id, capacity) values ($1, $2, $3, 1)',
    [orgId, created?.id, batch?.id],
  );
  const [hold] = await ownerQuery<{ id: string }>(
    "insert into holds (org_id, event_id, total_minor, currency, seat_ids, expires_at, created_at) values ($1, $2, 0, 'INR', '{}', now(), now()) returning id",
    [orgId, created?.id],
  );
  await ownerQuery(
    'insert into hold_batches (org_id, event_id, hold_id, ticket_type_id, batch_id, quantity, price_minor) values ($1, $2, $3, $4, $5, 1, 0)',
    [orgId, created?.id, hold?.id, type?.id, batch?.id],
  );
  return { venueId: venue?.id, eventId: created?.id };
};

describe('row-level security (tenant isolation)', () => {
  // One connection, so every query below reuses it: proves the org setting never outlives its transaction.
  const pool = new Pool({ connectionString: inject('databaseUrl'), max: 1 });
  const db: Db = drizzle(pool, { schema });
  const tenantDb = new TenantDb(db, db, db);
  let orgA: string;
  let orgB: string;

  beforeAll(async () => {
    [orgA = '', orgB = ''] = await seedOrganizations(2);
    await tenantDb.withTenant(orgA, (tx) =>
      tx.insert(auditEvents).values(event(orgA, 'a.happened')),
    );
    await tenantDb.withTenant(orgB, (tx) =>
      tx.insert(auditEvents).values(event(orgB, 'b.happened')),
    );
  });

  afterAll(() => pool.end());

  it('shows each org only its own rows', async () => {
    const seenByA = await tenantDb.withTenant(orgA, (tx) => tx.select().from(auditEvents));
    const seenByB = await tenantDb.withTenant(orgB, (tx) => tx.select().from(auditEvents));

    expect(seenByA.map((e) => e.orgId)).toEqual([orgA]);
    expect(seenByB.map((e) => e.orgId)).toEqual([orgB]);
  });

  it('covers every table that names an organization, except those of ids alone that find or serve every organization', async () => {
    const open = await ownerQuery<{ table: string }>(
      `select relname as table from pg_class
       join pg_attribute on attrelid = pg_class.oid and attname = 'org_id' and not attisdropped
       where relkind in ('r', 'p') and relnamespace = 'public'::regnamespace
         and not (relrowsecurity and exists (select 1 from pg_policy where polrelid = pg_class.oid))
       order by relname`,
    );
    expect(open.map(({ table }) => table)).toEqual([
      'mail_queue',
      'media_queue',
      'outbox_events',
      'payment_routes',
      'video_queue',
      'webhook_queue',
    ]);
  });

  it('keeps the batches of a store and what they have sold to that store, whether it reads or writes', async () => {
    const { eventId } = await insertShow(orgB, 'on_sale');
    const seen = await tenantDb.withTenant(orgA, async (tx) => [
      ...(await tx.select().from(ticketBatches)),
      ...(await tx.select().from(batchBuckets)),
      ...(await tx.select().from(holdBatches)),
    ]);
    expect(seen.filter((row) => row.orgId !== orgA)).toEqual([]);
    expect(await tenantDb.withTenant(orgB, (tx) => tx.select().from(holdBatches))).not.toEqual([]);
    expect(
      await tenantDb.withTenant(orgA, (tx) =>
        tx
          .update(batchBuckets)
          .set({ sold: 0 })
          .where(eq(batchBuckets.eventId, eventId!))
          .returning(),
      ),
    ).toEqual([]);
    expect(
      await tenantDb.withTenant(orgA, (tx) =>
        tx.delete(ticketBatches).where(eq(ticketBatches.eventId, eventId!)).returning(),
      ),
    ).toEqual([]);
    expect(
      await tenantDb.withTenant(orgB, (tx) =>
        tx.select().from(batchBuckets).where(eq(batchBuckets.eventId, eventId!)),
      ),
    ).toHaveLength(1);
  });

  it('refuses to write a row for another org', async () => {
    await expect(
      tenantDb.withTenant(orgA, (tx) => tx.insert(auditEvents).values(event(orgB, 'smuggled'))),
    ).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/violates row-level security policy/) },
    });
  });

  it('shows nothing when no org is set, including on a connection that served a tenant before', async () => {
    expect(await db.select().from(auditEvents)).toEqual([]);
    expect(await db.select().from(idempotencyKeys)).toEqual([]);
  });

  it('says that it is busy, in words that reach a person, when a query takes too long', async () => {
    await expect(tenantDb.forReport(orgA, takesTooLong)).rejects.toMatchObject({
      code: 'busy.reports',
    });
    await expect(tenantDb.asPublic(takesTooLong)).rejects.toMatchObject({ code: 'busy.too_many' });
  });

  it('keeps reports to their own organization, and to reading', async () => {
    const seen = await tenantDb.forReport(orgA, (tx) => tx.select().from(auditEvents));
    expect(new Set(seen.map((e) => e.orgId))).toEqual(new Set([orgA]));
    await expect(
      tenantDb.forReport(orgA, (tx) => tx.insert(auditEvents).values(event(orgA, 'x'))),
    ).rejects.toMatchObject({ cause: { code: '25006' } });
  });

  it('only updates the current org rows', async () => {
    await tenantDb.withTenant(orgA, (tx) => tx.insert(idempotencyKeys).values(key(orgA)));
    await tenantDb.withTenant(orgB, (tx) => tx.insert(idempotencyKeys).values(key(orgB)));

    const updated = await tenantDb.withTenant(orgA, (tx) =>
      tx
        .update(idempotencyKeys)
        .set({ requestHash: 'tampered' })
        .returning({ orgId: idempotencyKeys.orgId }),
    );
    expect(updated.map((row) => row.orgId)).toEqual([orgA]);

    const seenByB = await tenantDb.withTenant(orgB, (tx) => tx.select().from(idempotencyKeys));
    expect(seenByB.map((row) => row.requestHash)).toEqual(['h']);
  });

  it.each([
    [
      'change',
      () => tenantDb.withTenant(orgA, (tx) => tx.update(auditEvents).set({ action: 'tampered' })),
    ],
    ['delete', () => tenantDb.withTenant(orgA, (tx) => tx.delete(auditEvents))],
  ])(
    "does not let the app role %s audit events, even its own org's: the trail is append-only",
    async (_action, attempt) => {
      await expect(attempt()).rejects.toMatchObject({ cause: { code: '42501' } });
    },
  );

  it.each([
    [
      'change',
      () => tenantDb.withTenant(orgA, (tx) => tx.update(paymentRoutes).set({ orgId: orgB })),
    ],
    ['delete', () => tenantDb.withTenant(orgA, (tx) => tx.delete(paymentRoutes))],
  ])(
    'does not let the app role %s payment routes: where a payment belongs is written once',
    async (_action, attempt) => {
      await expect(attempt()).rejects.toMatchObject({ cause: { code: '42501' } });
    },
  );

  describe('a buyer looking for their own rows', () => {
    let mine: string;

    beforeAll(async () => {
      const [buyer = '', someoneElse = ''] = [randomUUID(), randomUUID()];
      mine = buyer;
      for (const id of [buyer, someoneElse]) {
        await ownerQuery('insert into "user" (id, name, email) values ($1, $2, $3)', [
          id,
          'Buyer',
          `${id}@example.test`,
        ]);
      }
      for (const [orgId, buyerId] of [
        [orgA, buyer],
        [orgB, buyer],
        [orgB, someoneElse],
      ]) {
        const [venue] = await ownerQuery<{ id: string }>(
          "insert into venues (org_id, name, timezone, capacity) values ($1, 'V', 'UTC', 1) returning id",
          [orgId],
        );
        const [show] = await ownerQuery<{ id: string }>(
          "insert into events (org_id, venue_id, name, starts_at, hold_ttl_seconds, max_tickets_per_hold) values ($1, $2, 'E', now(), 60, 1) returning id",
          [orgId, venue?.id],
        );
        await ownerQuery(
          "insert into holds (org_id, event_id, buyer_id, total_minor, currency, seat_ids, expires_at, created_at) values ($1, $2, $3, 0, 'INR', '{}', now(), now())",
          [orgId, show?.id, buyerId],
        );
      }
    });

    it("sees their holds in every store and nobody else's", async () => {
      const seen = await tenantDb.asBuyer(mine, (tx) =>
        tx.select({ orgId: holds.orgId, buyerId: holds.buyerId }).from(holds),
      );
      expect(seen.map(({ orgId }) => orgId).toSorted()).toEqual([orgA, orgB].toSorted());
      expect(seen.every(({ buyerId }) => buyerId === mine)).toBe(true);
    });

    it('sees no other table, and changes nothing', async () => {
      expect(await tenantDb.asBuyer(mine, (tx) => tx.select().from(auditEvents))).toEqual([]);
      expect(await tenantDb.asBuyer(mine, (tx) => tx.select().from(events))).toEqual([]);
      expect(
        await tenantDb.asBuyer(mine, (tx) => tx.update(holds).set({ totalMinor: 1 }).returning()),
      ).toEqual([]);
      expect(await tenantDb.asBuyer(mine, (tx) => tx.delete(holds).returning())).toEqual([]);
    });

    it('leaves nothing behind on the connection', async () => {
      await tenantDb.asBuyer(mine, (tx) => tx.select().from(holds));
      expect(await db.select().from(holds)).toEqual([]);
    });
  });

  describe('what people keep for later', () => {
    let [me, someoneElse] = ['', ''];
    let eventId = '';
    const saved = (userId: string) => ({ userId, eventId, savedAt: new Date() });
    const wait = (userId: string) => ({ orgId: orgA, userId, eventId, askedAt: new Date() });

    beforeAll(async () => {
      [me, someoneElse] = [randomUUID(), randomUUID()];
      for (const id of [me, someoneElse]) {
        await ownerQuery('insert into "user" (id, name, email) values ($1, $2, $3)', [
          id,
          'Buyer',
          `${id}@example.test`,
        ]);
      }
      eventId = (await insertShow(orgA, 'on_sale')).eventId!;
      for (const id of [me, someoneElse]) {
        await tenantDb.asBuyer(id, async (tx) => {
          await tx.insert(savedEvents).values(saved(id));
          await tx.insert(ticketWaits).values(wait(id));
        });
      }
    });

    it('is seen and changed by its person alone', async () => {
      const seen = await tenantDb.asBuyer(me, async (tx) => [
        ...(await tx.select().from(savedEvents)),
        ...(await tx.select().from(ticketWaits)),
      ]);
      expect(seen.map(({ userId }) => userId)).toEqual([me, me]);
      expect(
        await tenantDb.asBuyer(me, (tx) =>
          tx
            .delete(savedEvents)
            .where(sql`user_id = ${someoneElse}`)
            .returning(),
        ),
      ).toEqual([]);
      for (const attempt of [
        () => tenantDb.asBuyer(me, (tx) => tx.insert(savedEvents).values(saved(someoneElse))),
        () => tenantDb.asBuyer(me, (tx) => tx.insert(ticketWaits).values(wait(someoneElse))),
      ]) {
        await expect(attempt()).rejects.toMatchObject({
          cause: { message: expect.stringMatching(/violates row-level security policy/) },
        });
      }
    });

    it('is not seen by the organization whose event it is, nor by the public', async () => {
      for (const table of [savedEvents, ticketWaits]) {
        expect(await tenantDb.withTenant(orgA, (tx) => tx.select().from(table))).toEqual([]);
        expect(await tenantDb.forReport(orgA, (tx) => tx.select().from(table))).toEqual([]);
        expect(await tenantDb.asPublic((tx) => tx.select().from(table))).toEqual([]);
        expect(await db.select().from(table)).toEqual([]);
      }
    });

    it('is open to Kataar only where people asked it for something, and with one organization at most', async () => {
      const seen = await tenantDb.asKataar(orgB, async (tx) => ({
        waits: (
          await tx
            .select()
            .from(ticketWaits)
            .where(sql`event_id = ${eventId}`)
        ).length,
        saved: await tx.select().from(savedEvents),
        others: (await tx.select({ orgId: auditEvents.orgId }).from(auditEvents)).filter(
          ({ orgId }) => orgId !== orgB,
        ),
      }));
      expect(seen).toEqual({ waits: 2, saved: [], others: [] });
      expect(await tenantDb.asKataar(null, (tx) => tx.select().from(auditEvents))).toEqual([]);
      expect(await db.select().from(ticketWaits)).toEqual([]);
    });
  });

  describe('anyone looking at what is on sale', () => {
    it('sees published events of every store with venue and prices, and nothing of a draft', async () => {
      const shown = [await insertShow(orgA, 'on_sale'), await insertShow(orgB, 'on_sale')];
      const draft = await insertShow(orgA, 'draft');
      await tenantDb.withTenant(orgA, (tx) =>
        tx.insert(eventPeople).values(
          [shown[0]!, draft].map(({ eventId }) => ({
            orgId: orgA,
            eventId: eventId!,
            id: eventId!,
            kind: 'performer' as const,
            position: 0,
            name: 'Meera',
          })),
        ),
      );
      const seen = await tenantDb.asPublic(async (tx) => ({
        events: (await tx.select({ id: events.id }).from(events)).map(({ id }) => id),
        venues: (await tx.select({ id: venues.id }).from(venues)).map(({ id }) => id),
        prices: (await tx.select({ id: ticketTypes.eventId }).from(ticketTypes)).map(
          ({ id }) => id,
        ),
        people: await tx.select().from(eventPeople),
        batches: (await tx.select({ id: ticketBatches.eventId }).from(ticketBatches)).map(
          ({ id }) => id,
        ),
      }));

      expect(seen.events).toEqual(expect.arrayContaining(shown.map(({ eventId }) => eventId)));
      expect(seen.venues).toEqual(expect.arrayContaining(shown.map(({ venueId }) => venueId)));
      expect(seen.prices).toEqual(expect.arrayContaining(shown.map(({ eventId }) => eventId)));
      expect(seen.batches).toEqual(expect.arrayContaining(shown.map(({ eventId }) => eventId)));
      expect(seen.events).not.toContain(draft.eventId);
      expect(seen.venues).not.toContain(draft.venueId);
      expect(seen.prices).not.toContain(draft.eventId);
      // Explore has the names of what is on sale in `events`, and no pictures
      expect(seen.people).toEqual([]);
      expect(seen.batches).not.toContain(draft.eventId);
    });

    it('sees no buyer, sale or audit trail, and changes nothing', async () => {
      expect(await tenantDb.asPublic((tx) => tx.select().from(auditEvents))).toEqual([]);
      expect(await tenantDb.asPublic((tx) => tx.select().from(holds))).toEqual([]);
      expect(await tenantDb.asPublic((tx) => tx.select().from(batchBuckets))).toEqual([]);
      expect(await tenantDb.asPublic((tx) => tx.select().from(holdBatches))).toEqual([]);
      await expect(
        tenantDb.asPublic((tx) => tx.update(events).set({ name: 'tampered' })),
      ).rejects.toMatchObject({ cause: { code: '25006' } });
      expect(await db.select().from(events)).toEqual([]);
    });
  });

  it('does not let the app role switch row-level security off', async () => {
    await expect(pool.query('alter table audit_events disable row level security')).rejects.toThrow(
      /must be owner/,
    );
  });
});
