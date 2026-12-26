import { eq } from 'drizzle-orm';
import * as fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { currentBatch, isBatchOpen } from '@kataar/shared';
import { cheapestNow, nextTicketsAt } from '@/common/db/on-sale-now.js';
import { events, ticketBatches, ticketTypes } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import {
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

/** The page works out in TypeScript what Explore asks Postgres. Both have to say the same, above all in the millisecond in which a batch ends or opens. */

const HOUR_MS = 60 * 60 * 1000;
const START = Date.UTC(2030, 0, 1);
const at = (hour: number | null) => (hour === null ? null : new Date(START + hour * HOUR_MS));

const hour = fc.option(fc.nat(12));
const price = fc.nat(5);
interface Batch {
  priceMinor: number;
  opensAt: number | null;
  endsAt: number | null;
  isFull: boolean;
}
const batch: fc.Arbitrary<Batch> = fc
  .record({ priceMinor: price, opensAt: hour, endsAt: hour, isFull: fc.boolean() })
  .map((one) => ({
    ...one,
    endsAt: one.endsAt === null ? null : one.endsAt + (one.opensAt ?? 0) + 1,
  })); // an end comes after the opening
const last: fc.Arbitrary<Batch> = fc.record({
  priceMinor: price,
  opensAt: hour,
  endsAt: fc.constant(null),
  isFull: fc.constant(false),
});
const type = fc.record({
  priceMinor: price,
  batches: fc.oneof(
    fc.constant<Batch[]>([]),
    fc.tuple(fc.array(batch, { maxLength: 3 }), last).map(([before, rest]) => [...before, rest]),
  ),
});

describe('what a query says is on sale', () => {
  let t: TestApp;
  let organizer: Organizer;
  let venueId: string;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'on-sale-now');
    [venueId] = (
      await ownerQuery<{ id: string }>(
        "insert into venues (org_id, name, timezone, capacity) values ($1, 'V', 'UTC', 1) returning id",
        [organizer.orgId],
      )
    ).map(({ id }) => id) as [string];
  });
  afterAll(() => t.app.close());

  it('is what the page says, a millisecond before each change, at it and after it', async () => {
    const { orgId } = organizer;
    const run = fc.assert(
      fc.asyncProperty(fc.array(type, { minLength: 1, maxLength: 3 }), hour, (types, opens) =>
        t.app.get(TenantDb).withTenant(orgId, async (tx) => {
          const [event] = await tx
            .insert(events)
            .values({
              orgId,
              venueId,
              name: 'E',
              startsAt: at(1_000)!,
              status: 'on_sale',
              salesOpenAt: at(opens),
              holdTtlSeconds: 60,
              maxTicketsPerHold: 1,
            })
            .returning({ id: events.id });
          const eventId = event!.id;
          for (const [index, { priceMinor, batches }] of types.entries()) {
            const [made] = await tx
              .insert(ticketTypes)
              .values({ orgId, eventId, name: `T${index}`, priceMinor, currency: 'INR' })
              .returning({ id: ticketTypes.id });
            const rows = batches.map((one, position) => ({
              orgId,
              eventId,
              ticketTypeId: made!.id,
              position,
              name: `B${position}`,
              priceMinor: one.priceMinor,
              opensAt: at(one.opensAt),
              endsAt: at(one.endsAt),
              quantity: one.isFull ? 1 : null,
              fullAt: one.isFull ? at(0) : null,
            }));
            if (rows.length > 0) {
              await tx.insert(ticketBatches).values(rows);
            }
          }
          const changes = [
            opens,
            ...types.flatMap(({ batches }) =>
              batches.flatMap(({ opensAt, endsAt }) => [opensAt, endsAt]),
            ),
          ].flatMap((time) => at(time) ?? []);
          for (const now of [at(-1)!, ...changes].flatMap((time) =>
            [-1, 0, 1].map((ms) => new Date(time.getTime() + ms)),
          )) {
            const [asked] = await tx
              .select({ price: cheapestNow(now), next: nextTicketsAt(now) })
              .from(events)
              .where(eq(events.id, eventId));
            const sells = types.map((one) => {
              const found = currentBatch(
                one.batches.map((own) => ({
                  priceMinor: own.priceMinor,
                  opensAt: at(own.opensAt),
                  endsAt: at(own.endsAt),
                  soldOut: own.isFull,
                })),
                now,
              );
              return {
                priceMinor: found?.priceMinor ?? one.priceMinor,
                opensAt: found && !isBatchOpen(found, now) ? found.opensAt : null,
              };
            });
            const next = sells.every(({ opensAt }) => opensAt)
              ? new Date(Math.min(...sells.map(({ opensAt }) => opensAt!.getTime())))
              : null;
            const onSale = sells.filter(({ opensAt }) => opensAt?.getTime() === next?.getTime());
            const haveOpened = opens === null || at(opens)! <= now;
            expect({ now, ...asked }).toEqual({
              now,
              price: Math.min(...onSale.map(({ priceMinor }) => priceMinor)),
              next: haveOpened ? next : null,
            });
          }
        }),
      ),
      { numRuns: 60 },
    );
    await expect(run).resolves.toBeUndefined();
  });
});
