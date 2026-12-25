import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  type EventSetup,
  hasOpenedOnline,
  type Json,
  salesEndOf,
  type ShowSales,
  type TicketBatch,
} from '@kataar/shared';
import { standingClub, type VenueResponse } from '@test/fixtures.js';
import {
  type Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  signInWithCode,
  type TestApp,
} from '@test/support.js';

/**
 * Batches as somebody could set them up, sales at the door and online, and a new date, opening or end every now and then, in any order. Whatever is refused because of a
 * batch names one that the organizer can still change. With that change it works, and at the end nothing is stuck either. What a buyer has from online stays as it was then.
 */

const HOUR = 3600;
const PLACES = 8;

interface Typed {
  number: 1 | 2 | null;
  /** Hours after what comes before it. */
  opens: number | null;
  ends: number | null;
}
interface Plan {
  typed: Typed[];
  lastOpens: number | null;
  /** Hours from now. Null: at once. */
  salesOpen: number | null;
  salesEnd: 'with the start' | 'before it' | 'with the end';
}
type Step =
  | { do: 'sell'; online: boolean; tickets: number; after: 'confirm' | 'let go' | 'nothing' }
  /** The door only holds them, so that a buyer gets one of the next batch. An hour later they are back. */
  | { do: 'sell behind a hold'; tickets: number }
  | { do: 'wait'; hours: number }
  | { do: 'move'; hours: number }
  | { do: 'open'; hours: number | null }
  | { do: 'say the end'; minutes: number }
  /** Another number and end for the batch that buyers can have now. Null: it ends at once. */
  | { do: 'change what is on sale'; more: number; endsIn: number | null };

const gap = fc.integer({ min: 12, max: 48 });
/** Every other time none. */
const perhaps = <T>(one: fc.Arbitrary<T>) => fc.option(one, { freq: 2 });
const typed = fc.record({
  number: fc.constantFrom(1 as const, 2 as const, null),
  opens: perhaps(gap),
  ends: perhaps(gap),
});
const plan: fc.Arbitrary<Plan> = fc.record({
  typed: fc.array(typed, { minLength: 1, maxLength: 3 }),
  lastOpens: perhaps(gap),
  salesOpen: perhaps(fc.integer({ min: 24, max: 96 })),
  salesEnd: fc.constantFrom(
    'with the start' as const,
    'before it' as const,
    'with the end' as const,
  ),
});
const step: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 7,
    arbitrary: fc.record({
      do: fc.constant('sell' as const),
      online: fc.boolean(),
      tickets: fc.integer({ min: 1, max: 2 }),
      after: fc.constantFrom('confirm' as const, 'let go' as const, 'nothing' as const),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      do: fc.constant('sell behind a hold' as const),
      tickets: fc.integer({ min: 1, max: 2 }),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      do: fc.constant('wait' as const),
      hours: fc.integer({ min: 1, max: 60 }),
    }),
  },
  {
    weight: 4,
    arbitrary: fc.record({
      do: fc.constant('move' as const),
      hours: fc.integer({ min: 30, max: 400 }),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('open' as const),
      hours: fc.option(fc.integer({ min: 1, max: 200 })),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('say the end' as const),
      minutes: fc.integer({ min: 5, max: 300 }),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      do: fc.constant('change what is on sale' as const),
      more: fc.integer({ min: -2, max: 2 }),
      endsIn: fc.option(fc.integer({ min: 1, max: 60 })),
    }),
  },
);

let t: TestApp;
let organizer: Organizer;
let club: VenueResponse;
/** A buyer has one hold at a time, so they take turns. */
let buyers: Client[];

beforeAll(async () => {
  t = await createTestApp();
  organizer = await createOrganizer(t, 'way-out');
  club = (await organizer.api('POST', '/v1/venues', standingClub(PLACES))).json<VenueResponse>();
  buyers = await Promise.all(Array.from({ length: 14 }, () => signInWithCode(t)));
});
afterAll(() => t.app.close());

const now = () => t.clock.now().getTime();
const inHours = (hours: number) => new Date(now() + hours * HOUR * 1000).toISOString();
const floor = () => club.sections[0]!.id;

const onSale = async ({
  typed: batches,
  lastOpens,
  salesOpen,
  salesEnd,
}: Plan): Promise<string> => {
  let at = salesOpen ?? 0;
  const next = (hours: number | null) => (hours === null ? null : inHours((at += hours)));
  const early = batches.map(({ number, opens, ends }, index) => ({
    name: `Batch ${index + 1}`,
    priceMinor: 1_000 * (index + 1),
    quantity: number,
    opensAt: next(opens),
    endsAt: next(ends ?? (number === null ? 24 : null)),
  }));
  const last = { name: 'Regular', priceMinor: 9_000, opensAt: next(lastOpens) };
  const [startsAt, endsAt] = [inHours(500), inHours(503)];
  const salesEndAt = { 'with the start': null, 'before it': inHours(450), 'with the end': endsAt }[
    salesEnd
  ];
  const body = {
    venueId: club.id,
    name: 'Any order',
    startsAt,
    endsAt,
    endIsGuess: true,
    salesOpenAt: salesOpen === null ? null : inHours(salesOpen),
    salesEndAt,
    holdTtlSeconds: 60,
  };
  const created = await organizer.api('POST', '/v1/events', {
    ...body,
    ticketTypes: [
      {
        name: 'Floor',
        priceMinor: 9_000,
        currency: 'INR',
        sectionIds: [floor()],
        batches: [...early, last],
      },
    ],
  });
  assert.equal(created.statusCode, 201, created.body);
  const { id } = created.json<{ id: string }>();
  assert.equal((await organizer.api('POST', `/v1/events/${id}/publish`)).statusCode, 200);
  return id;
};

const figures = async (id: string) =>
  (await organizer.api('GET', `/v1/events/${id}/sales`)).json<Json<ShowSales>>();
const read = async (id: string) =>
  (await organizer.api('GET', `/v1/events/${id}`)).json<Json<EventSetup>>();

/** The least that is left of the batches: those with tickets sell what they have, or end in the next minutes, and the last one waits for nothing. */
const wayOut = async (id: string, from: number): Promise<void> => {
  const { batches, show } = await figures(id);
  const soon = Math.max(now(), from, Date.parse(show.salesOpenAt ?? '1970'));
  const less = batches.flatMap(
    ({ name, priceMinor, quantity, opensAt, endsAt, mayChange }, index): Json<TicketBatch>[] => {
      const isLast = index === batches.length - 1;
      if (hasOpenedOnline(mayChange)) {
        return [asSetUp({ name, priceMinor, quantity, opensAt, endsAt })];
      }
      if (mayChange === 'all' && !isLast) {
        return [];
      }
      return [
        {
          name,
          priceMinor,
          quantity,
          opensAt: null,
          endsAt:
            isLast || quantity !== null
              ? null
              : new Date(soon + (index + 1) * 60_000).toISOString(),
        },
      ];
    },
  );
  const answer = await organizer.api('PUT', `/v1/events/${id}/batches`, {
    ticketType: 'Floor',
    batches: less,
  });
  assert.equal(answer.statusCode, 200, `${answer.body} for ${JSON.stringify(less)}`);
};

/** Changes the batch that buyers can have now. Refused when that leaves it fewer than it has sold, or does not fit the times around it. */
const changeOnSale = async (id: string, more: number, endsIn: number | null): Promise<boolean> => {
  const { batches } = await figures(id);
  const changed = batches.map((batch) => {
    if (batch.mayChange !== 'quantity_and_end') {
      return asSetUp(batch);
    }
    const quantity = batch.quantity === null ? null : Math.max(1, batch.quantity + more);
    return {
      ...asSetUp(batch),
      quantity,
      ...(endsIn === null ? { endsNow: true } : { endsAt: inHours(endsIn) }),
    };
  });
  const answer = await organizer.api('PUT', `/v1/events/${id}/batches`, {
    ticketType: 'Floor',
    batches: changed,
  });
  assert.ok(
    answer.statusCode === 200 || answer.json<{ code?: string }>().code?.startsWith('batch.'),
    answer.body,
  );
  return (
    answer.statusCode === 200 && batches.some(({ mayChange }) => mayChange === 'quantity_and_end')
  );
};

/** Asks for it, and if a batch is in the way, once more after that has been changed. True when a batch was. */
const ask = async (
  id: string,
  change: () => ReturnType<Organizer['api']>,
  from = 0,
): Promise<boolean> => {
  const said = async () =>
    (await change()).json<{ code?: string; message?: string; details?: { batch?: string } }>();
  const { code, message, details } = await said();
  if (!code?.startsWith('batch.')) {
    return false;
  }
  const named = (await figures(id)).batches.find(({ name }) => name === details?.batch);
  assert.ok(
    named && named.mayChange !== 'nothing',
    `${code} names ${details?.batch}, which nobody can change: ${message}`,
  );
  await wayOut(id, from);
  const again = (await said()).code;
  assert.ok(!again?.startsWith('batch.'), `${again} after the way out of ${code}`);
  return true;
};

/** What buyers are told has a time to come true: nothing opens once sales are over, and before they open nothing ends. */
const assertPossible = async (id: string): Promise<void> => {
  const { ticketTypes, salesOpenAt, ...event } = await read(id);
  const salesEnd = salesEndOf({
    startsAt: Date.parse(event.startsAt),
    salesEndAt: event.salesEndAt && Date.parse(event.salesEndAt),
  }) as number;
  const opening = Date.parse(salesOpenAt ?? '1970');
  for (const { name, opensAt, endsAt } of ticketTypes[0]!.batches) {
    if (salesEnd > now() && opensAt && Date.parse(opensAt) > now()) {
      assert.ok(Date.parse(opensAt) < salesEnd, `${name} opens when sales are over`);
    }
    if (opening > now() && endsAt) {
      assert.ok(Date.parse(endsAt) > opening, `${name} ends before sales open`);
    }
  }
};

/** What was sold stays sold, by its name and price, whatever is changed around it. */
const assertSold = async (id: string, sold: Map<string, number>): Promise<void> => {
  const counted = (await figures(id)).batches
    .filter((batch) => batch.sold > 0)
    .map((batch) => [`${batch.name} at ${batch.priceMinor}`, batch.sold] as const);
  assert.deepEqual(new Map(counted), sold);
};

/** What a buyer has read of a batch stays for good: its name, price and opening. */
const assertAsBought = async (
  id: string,
  bought: Map<string, Json<TicketBatch>>,
): Promise<void> => {
  const { batches } = await figures(id);
  for (const [name, was] of bought) {
    const is = batches.find((batch) => batch.name === name)!;
    assert.deepEqual(
      [is.priceMinor, is.opensAt, hasOpenedOnline(is.mayChange)],
      [was.priceMinor, was.opensAt, true],
      `${name} was bought online`,
    );
  }
};
const asSetUp = ({
  name,
  priceMinor,
  quantity,
  opensAt,
  endsAt,
}: Json<TicketBatch>): Json<TicketBatch> => ({ name, priceMinor, quantity, opensAt, endsAt });

it('nothing about batches is ever refused without something that the organizer can change', async () => {
  let refusals = 0;
  let changedOnSale = 0;
  let tickets = 0;
  let online = 0;
  await fc.assert(
    fc.asyncProperty(plan, fc.array(step, { maxLength: 14, size: 'max' }), async (set, steps) => {
      const id = await onSale(set);
      const sold = new Map<string, number>();
      const bought = new Map<string, Json<TicketBatch>>();
      const sell = async (
        buyer: Client | null,
        quantity: number,
        after: 'confirm' | 'let go' | 'nothing',
      ) => {
        const body = { generalAdmission: [{ sectionId: floor(), quantity }] };
        const asked = buyer
          ? buyer.request('POST', `/v1/store/${organizer.slug}/events/${id}/holds`, { body })
          : organizer.api('POST', `/v1/events/${id}/holds`, body);
        const { id: holdId, totalMinor } = (await asked).json<{ id: string; totalMinor: number }>();
        if (after === 'let go') {
          await organizer.api('DELETE', `/v1/holds/${holdId}`);
        }
        if (
          after !== 'confirm' ||
          (await organizer.api('POST', `/v1/holds/${holdId}/confirm`)).statusCode !== 200
        ) {
          return;
        }
        const priceMinor = totalMinor / quantity;
        const from = (await figures(id)).batches.find((batch) => batch.priceMinor === priceMinor)!;
        const key = `${from.name} at ${priceMinor}`;
        sold.set(key, (sold.get(key) ?? 0) + quantity);
        tickets += quantity;
        if (!buyer) {
          return;
        }
        bought.set(from.name, asSetUp(from));
        online += quantity;
      };
      for (const [turn, next] of steps.entries()) {
        switch (next.do) {
          case 'sell':
            await sell(next.online ? buyers[turn]! : null, next.tickets, next.after);
            break;
          case 'sell behind a hold':
            await sell(null, next.tickets, 'nothing');
            await sell(buyers[turn]!, 1, 'confirm');
            t.clock.advance(HOUR);
            break;
          case 'wait':
            t.clock.advance(next.hours * HOUR);
            break;
          case 'move': {
            const startsAt = inHours(next.hours);
            if (
              await ask(id, () =>
                organizer.owner.request('PUT', `/v1/events/${id}/date`, { body: { startsAt } }),
              )
            ) {
              refusals++;
            }
            break;
          }
          case 'open': {
            const salesOpenAt = next.hours === null ? null : inHours(next.hours);
            if (
              await ask(
                id,
                () =>
                  organizer.api('PUT', `/v1/events/${id}/opening`, {
                    salesOpenAt,
                    waitingRoom: false,
                  }),
                Date.parse(salesOpenAt ?? '1970'),
              )
            ) {
              refusals++;
            }
            break;
          }
          case 'say the end': {
            const endsAt = new Date(
              Date.parse((await read(id)).startsAt) + next.minutes * 60_000,
            ).toISOString();
            if (await ask(id, () => organizer.api('PUT', `/v1/events/${id}/end`, { endsAt }))) {
              refusals++;
            }
            break;
          }
          case 'change what is on sale':
            if (await changeOnSale(id, next.more, next.endsIn)) {
              changedOnSale++;
            }
            break;
        }
        await assertPossible(id);
        await assertSold(id, sold);
        await assertAsBought(id, bought);
      }
      await wayOut(id, 0);
      await assertSold(id, sold);
      await assertAsBought(id, bought);
    }),
    { numRuns: 60 },
  );
  // Or this has proved nothing. How often each happens is chance, so once is enough
  expect(refusals).toBeGreaterThan(0);
  expect(changedOnSale).toBeGreaterThan(0);
  expect(tickets).toBeGreaterThan(0);
  expect(online).toBeGreaterThan(0);
  // As in `inventory.property.test.ts`: seconds alone, and more than the usual minute beside other work
}, 180_000);
