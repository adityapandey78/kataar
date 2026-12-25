import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type Checkout,
  CheckoutDriver,
  eventually,
  HOLD_TTL_SECONDS,
  openTestStore,
  type TestStore,
} from '@test/checkout-driver.js';
import {
  eventFor,
  placedTheatre,
  publishedEvent,
  type PublishedEvent,
  smallTheatre,
  standingClub,
  type VenueResponse,
} from '@test/fixtures.js';
import {
  Client,
  createOrganizer,
  type Organizer,
  ownerQuery,
  signInWithCode,
  signInCodeFor,
  type TestApp,
  uniqueEmail,
} from '@test/support.js';

interface Hold {
  id: string;
  status: string;
  totalMinor: number;
  seatIds: string[];
}

const floorOf = (onSale: PublishedEvent) =>
  onSale.venue.sections.find((section) => section.kind === 'general_admission')?.id ?? '';
const code = (res: { json: () => unknown }) => (res.json() as { code?: string }).code;
const sendCode = (client: Client, email: string, type = 'sign-in') =>
  client.request('POST', '/v1/auth/email-otp/send-verification-otp', { body: { email, type } });
const signIn = (client: Client, email: string, otp: string) =>
  client.request('POST', '/v1/auth/sign-in/email-otp', { body: { email, otp } });

describe('storefront (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  let driver: CheckoutDriver;
  let store: string;
  let closeStore: TestStore['close'];

  beforeAll(async () => {
    ({ t, organizer, driver, store, close: closeStore } = await openTestStore('store'));
  });

  afterAll(() => closeStore());

  const holdFloor = (buyer: Client, onSale: PublishedEvent, quantity = 1, headers = {}) =>
    buyer.request('POST', `${store}/events/${onSale.event.id}/holds`, {
      body: { generalAdmission: [{ sectionId: floorOf(onSale), quantity }] },
      headers,
    });

  describe('signing in with an emailed code', () => {
    it('creates a verified account on first use, and signs the same account in next time', async () => {
      const email = uniqueEmail('buyer');
      await signInWithCode(t, email);
      await signInWithCode(t, email);

      expect(
        await ownerQuery('select email_verified from "user" where email = $1', [email]),
      ).toEqual([{ email_verified: true }]);
    });

    it('accepts a code once', async () => {
      const email = uniqueEmail('buyer');
      await signInWithCode(t, email);

      expect((await signIn(new Client(t.http), email, signInCodeFor(t, email))).statusCode).toBe(
        400,
      );
    });

    it('stops accepting the right code after repeated wrong guesses', async () => {
      const email = uniqueEmail('buyer');
      const client = new Client(t.http);
      await sendCode(client, email);
      const right = signInCodeFor(t, email);
      const wrong = right === '000000' ? '000001' : '000000';
      for (let guess = 0; guess < 3; guess++) {
        await signIn(client, email, wrong);
      }

      expect((await signIn(client, email, right)).statusCode).toBeGreaterThanOrEqual(400);
    });

    it('limits codes per email address, however the address is capitalised', async () => {
      const email = uniqueEmail('buyer');
      const statuses: number[] = [];
      for (let i = 0; i < 6; i++) {
        statuses.push(
          (await sendCode(new Client(t.http), i % 2 ? email.toUpperCase() : email)).statusCode,
        );
      }

      expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    });

    it('offers codes for signing in only', async () => {
      const client = new Client(t.http);
      const email = uniqueEmail('buyer');

      expect((await sendCode(client, email, 'forget-password')).statusCode).toBe(404);
      for (const path of [
        'email-otp/request-password-reset',
        'forget-password/email-otp',
        'email-otp/verify-email',
      ]) {
        expect(
          (await client.request('POST', `/v1/auth/${path}`, { body: { email, otp: '123456' } }))
            .statusCode,
        ).toBe(404);
      }
    });
  });

  describe('browsing', () => {
    it('shows anyone the events on sale, with venue, sections and prices', async () => {
      const onSale = await driver.theatre();
      const anyone = new Client(t.http);

      const list = (await anyone.request('GET', store)).json<{
        name: string;
        events: { id: string }[];
      }>();
      expect(list.name).toBe('store org');
      const listed = list.events.filter((event) => event.id === onSale.event.id);
      expect(listed).toMatchObject([
        { venue: { name: 'Rang Bhavan' }, cheapest: { priceMinor: 103_436, currency: 'INR' } },
      ]);

      const event = (await anyone.request('GET', `${store}/events/${onSale.event.id}`)).json();
      expect(event).toMatchObject({
        id: onSale.event.id,
        venue: { name: 'Rang Bhavan', timezone: 'Asia/Kolkata' },
        sections: [
          {
            name: 'Stalls',
            kind: 'reserved',
            priceMinor: 258_850,
            bookingFeeMinor: 8_850,
            currency: 'INR',
          },
          {
            name: 'Floor',
            kind: 'general_admission',
            priceMinor: 103_436,
            bookingFeeMinor: 3_536,
            currency: 'INR',
          },
        ],
      });
    });

    it('shows anyone the type of an event, but not the word its organizer has for it', async () => {
      const { event: typed } = await publishedEvent(organizer.api, smallTheatre, { type: 'plays' });
      const { event: own } = await publishedEvent(organizer.api, smallTheatre, {
        suggestedType: 'Kite flying',
      });

      const anyone = new Client(t.http);
      const [list, page, ownPage] = [
        await anyone.request('GET', store),
        await anyone.request('GET', `${store}/events/${typed.id}`),
        await anyone.request('GET', `${store}/events/${own.id}`),
      ];
      expect(
        list.json<{ events: { id: string }[] }>().events.find(({ id }) => id === typed.id),
      ).toMatchObject({ type: 'plays', category: 'theatre' });
      expect(page.json()).toMatchObject({ type: 'plays', category: 'theatre' });
      expect(ownPage.json()).toMatchObject({ type: null, category: 'other' });
      for (const { body } of [list, ownPage]) {
        expect(body).not.toContain('Kite flying');
      }
    });

    it('says whether the venue has a map to show', async () => {
      const answers: boolean[] = [];
      for (const venue of [placedTheatre, smallTheatre]) {
        const { event } = await publishedEvent(organizer.api, venue);
        answers.push(
          (await new Client(t.http).request('GET', `${store}/events/${event.id}`)).json<{
            hasMap: boolean;
          }>().hasMap,
        );
      }
      expect(answers).toEqual([true, false]);
    });

    it('says in a word on the list of events which of them have no places left, with a waiting room too', async () => {
      const names = new Map<string, string>();
      for (const [name, sold, waitingRoom] of [
        ['roomy', 0, false],
        ['full', 2, false],
        ['full, with a waiting room', 2, true],
      ] as const) {
        const { event, venue } = await publishedEvent(
          organizer.api,
          standingClub(2),
          { waitingRoom },
          0,
        );
        names.set(event.id, name);
        if (sold === 0) {
          continue;
        }
        const hold = await organizer.api('POST', `/v1/events/${event.id}/holds`, {
          seatIds: [],
          generalAdmission: [{ sectionId: venue.sections[0]?.id, quantity: sold }],
        });
        expect(hold.statusCode).toBe(201);
      }
      const { events } = (await new Client(t.http).request('GET', store)).json<{
        events: { id: string; left: string }[];
      }>();
      const left = events.flatMap(({ id, left: word }) =>
        names.has(id) ? [[names.get(id), word]] : [],
      );
      expect(Object.fromEntries(left)).toEqual({
        roomy: 'many',
        full: 'none',
        'full, with a waiting room': 'none',
      });
    });

    it('says when sales open, until they have', async () => {
      const [startsAt, salesOpenAt] = [172_800_000, 3_600_000].map((ms) =>
        new Date(t.clock.now().getTime() + ms).toISOString(),
      );
      const { event } = await publishedEvent(organizer.api, smallTheatre, {
        startsAt,
        salesOpenAt,
      });
      const seen = async () => {
        const anyone = new Client(t.http);
        const { events } = (await anyone.request('GET', store)).json<{
          events: { id: string; salesOpenAt: string | null }[];
        }>();
        const { salesOpenAt: opensAt, now } = (
          await anyone.request('GET', `${store}/events/${event.id}`)
        ).json<{ salesOpenAt: string | null; now: string }>();
        return { listed: events.find(({ id }) => id === event.id)?.salesOpenAt, opensAt, now };
      };
      const before = await seen();
      expect(before).toMatchObject({ listed: salesOpenAt, opensAt: salesOpenAt });
      expect(Math.abs(Date.parse(before.now) - t.clock.now().getTime())).toBeLessThan(60_000);
      t.clock.advance(3600);
      expect(await seen()).toMatchObject({ listed: null, opensAt: null });
    });

    it('sells nothing while sales are closed, but lets someone who is paying finish', async () => {
      const onSale = await driver.theatre();
      const [paying, late] = [
        await signInWithCode(t, uniqueEmail('paying')),
        await signInWithCode(t, uniqueEmail('late')),
      ];
      const held = (await holdFloor(paying, onSale)).json<Hold>();
      const seen = async () =>
        (await late.request('GET', `${store}/events/${onSale.event.id}`)).json<{ status: string }>()
          .status;

      expect((await organizer.api('POST', `/v1/events/${onSale.event.id}/close`)).statusCode).toBe(
        200,
      );
      expect(await seen()).toBe('closed');
      const refused = await holdFloor(late, onSale);
      expect([refused.statusCode, code(refused)]).toEqual([409, 'hold.event_not_on_sale']);
      const checkout = (
        await paying.request('POST', `${store}/holds/${held.id}/checkout`, {
          body: { provider: 'razorpay' },
        })
      ).json<Checkout>();
      await driver.deliver(driver.buyerPays(checkout));
      expect(
        (await driver.settled(checkout.id, ({ status }) => status === 'completed')).status,
      ).toBe('completed');

      await organizer.api('POST', `/v1/events/${onSale.event.id}/reopen`);
      expect(await seen()).toBe('on_sale');
      expect((await holdFloor(late, onSale)).statusCode).toBe(201);
    });

    it('stops selling online when the event starts, while the box office goes on', async () => {
      const startsAt = new Date(t.clock.now().getTime() + 60_000).toISOString();
      const onSale = await publishedEvent(organizer.api, smallTheatre, { startsAt });
      const buyer = await signInWithCode(t, uniqueEmail('late'));
      // Theirs has run out by then, and is no reason to be told that they still hold tickets
      expect((await holdFloor(buyer, onSale)).statusCode).toBe(201);
      t.clock.advance(3600);

      const refused = await holdFloor(buyer, onSale);
      expect([refused.statusCode, code(refused)]).toEqual([409, 'hold.event_started']);
      expect(
        (await buyer.request('GET', `${store}/events/${onSale.event.id}`)).json(),
      ).toMatchObject({ status: 'closed' });
      const atTheDoor = await organizer.api('POST', `/v1/events/${onSale.event.id}/holds`, {
        generalAdmission: [{ sectionId: floorOf(onSale), quantity: 1 }],
      });
      expect(atTheDoor.statusCode).toBe(201);
    });

    it('keeps an event in its store until it ends, also when its sales ended before', async () => {
      const at = (minutes: number) =>
        new Date(t.clock.now().getTime() + minutes * 60_000).toISOString();
      const { event } = await publishedEvent(organizer.api, smallTheatre, {
        startsAt: at(60),
        endsAt: at(180),
        doorsAt: at(30),
        salesEndAt: at(50),
      });
      const listed = async () =>
        (await new Client(t.http).request('GET', store))
          .json<{ events: { id: string; status: string }[] }>()
          .events.find(({ id }) => id === event.id)?.status;

      const page = (
        await new Client(t.http).request('GET', `${store}/events/${event.id}`)
      ).json<object>();
      expect(page).toMatchObject({
        status: 'on_sale',
        endsAt: expect.any(String),
        doorsAt: expect.any(String),
      });
      expect(await listed()).toBe('on_sale');
      t.clock.advance(55 * 60);
      expect(await listed()).toBe('closed');
      t.clock.advance(120 * 60);
      expect(await listed()).toBe('closed');
      t.clock.advance(6 * 60);
      expect(await listed()).toBeUndefined();
    });

    it('says of an end whether anybody has said it, or a form filled it in', async () => {
      const at = (minutes: number) =>
        new Date(t.clock.now().getTime() + minutes * 60_000).toISOString();
      const endOf = async (change: object) => {
        const { event } = await publishedEvent(organizer.api, smallTheatre, {
          startsAt: at(60),
          endsAt: at(180),
          ...change,
        });
        return (
          await new Client(t.http).request('GET', `${store}/events/${event.id}`)
        ).json<object>();
      };
      expect(await endOf({ endIsGuess: true })).toMatchObject({
        endsAt: expect.any(String),
        endIsGuess: true,
        isPass: false,
      });
      expect(await endOf({})).toMatchObject({ endsAt: expect.any(String), endIsGuess: false });
    });

    it("hides drafts, other organizers' events and unknown stores", async () => {
      const venue = (await organizer.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      const draft = (await organizer.api('POST', '/v1/events', eventFor(venue))).json<{
        id: string;
      }>();
      const other = await createOrganizer(t, 'rival');
      const onSale = await driver.theatre();
      const anyone = new Client(t.http);

      expect((await anyone.request('GET', store)).body).not.toContain(draft.id);
      expect((await anyone.request('GET', `${store}/events/${draft.id}`)).statusCode).toBe(404);
      expect(
        (await anyone.request('GET', `/v1/store/${other.slug}/events/${onSale.event.id}`))
          .statusCode,
      ).toBe(404);
      expect((await anyone.request('GET', '/v1/store/no-such-store')).statusCode).toBe(404);
    });
  });

  describe('buying', () => {
    it('takes a signed-in buyer from seats to a paid booking', async () => {
      const onSale = await driver.theatre();
      const buyer = await signInWithCode(t);

      const hold = (await holdFloor(buyer, onSale, 2)).json<Hold>();
      const opened = await buyer.request('POST', `${store}/holds/${hold.id}/checkout`, {
        body: { provider: 'razorpay' },
      });
      expect(opened.statusCode).toBe(201);
      const checkout = opened.json<Checkout>();
      await driver.deliver(driver.buyerPays(checkout));

      const paid = await eventually(
        async () =>
          (await buyer.request('GET', `${store}/checkouts/${checkout.id}`)).json<Checkout>(),
        (current) => current.status === 'completed',
      );
      expect(paid).toMatchObject({ status: 'completed', amountMinor: 2 * 103_436 });
    });

    it('needs a signed-in buyer; an organizer key is not one', async () => {
      const onSale = await driver.theatre();

      expect((await holdFloor(new Client(t.http), onSale)).statusCode).toBe(401);
      expect(
        (await organizer.api('POST', `${store}/events/${onSale.event.id}/holds`, {})).statusCode,
      ).toBe(401);
    });

    it('gives a buyer no organizer access', async () => {
      const onSale = await driver.theatre();
      const buyer = await signInWithCode(t);

      expect((await buyer.request('GET', `/v1/events/${onSale.event.id}`)).statusCode).toBe(403);
      expect(
        (await buyer.request('POST', `/v1/events/${onSale.event.id}/holds`, { body: {} }))
          .statusCode,
      ).toBe(403);
    });

    it("keeps one buyer's hold and checkout from every other buyer", async () => {
      const onSale = await driver.theatre();
      const [asha, ravi] = [await signInWithCode(t), await signInWithCode(t)];
      const hold = (await holdFloor(asha, onSale)).json<Hold>();

      expect((await ravi.request('GET', `${store}/holds/${hold.id}`)).statusCode).toBe(404);
      expect((await ravi.request('DELETE', `${store}/holds/${hold.id}`)).statusCode).toBe(404);
      expect(
        (
          await ravi.request('POST', `${store}/holds/${hold.id}/checkout`, {
            body: { provider: 'razorpay' },
          })
        ).statusCode,
      ).toBe(404);

      const checkout = (
        await asha.request('POST', `${store}/holds/${hold.id}/checkout`, {
          body: { provider: 'razorpay' },
        })
      ).json<Checkout>();
      expect((await ravi.request('GET', `${store}/checkouts/${checkout.id}`)).statusCode).toBe(404);
      expect((await asha.request('GET', `${store}/checkouts/${checkout.id}`)).statusCode).toBe(200);
    });

    it("never replays one buyer's response to another who sends the same Idempotency-Key", async () => {
      const onSale = await driver.theatre();
      const [asha, ravi] = [await signInWithCode(t), await signInWithCode(t)];
      const key = { 'idempotency-key': 'order-1' };

      const first = (await holdFloor(asha, onSale, 1, key)).json<Hold>();
      const retried = (await holdFloor(asha, onSale, 1, key)).json<Hold>();
      const others = (await holdFloor(ravi, onSale, 1, key)).json<Hold>();

      expect(retried.id).toBe(first.id);
      expect(others.id).not.toBe(first.id);
    });
  });

  it('shows a hold with its seats named and the server time to count down from', async () => {
    const onSale = await driver.theatre();
    const [stalls] = onSale.venue.sections;
    const buyer = await signInWithCode(t);
    const { seatIds } = (
      await buyer.request('GET', `${store}/events/${onSale.event.id}/sections/${stalls?.id}/seats`)
    ).json<{ seatIds: string[] }>();
    const placed = await buyer.request('POST', `${store}/events/${onSale.event.id}/holds`, {
      body: { seatIds: [seatIds[6], seatIds[0]] },
    });

    const hold = (await buyer.request('GET', `${store}/holds/${placed.json<Hold>().id}`)).json<{
      seats: object[];
      totalMinor: number;
      bookingFeeMinor: number;
      now: string;
    }>();
    expect([hold.totalMinor, hold.bookingFeeMinor]).toEqual([500_000, 17_700]);
    expect(hold.seats).toEqual([
      { section: 'Stalls', row: 'A', number: 1 },
      { section: 'Stalls', row: 'B', number: 2 },
    ]);
    expect(Math.abs(Date.parse(hold.now) - t.clock.now().getTime())).toBeLessThan(5_000);
  });

  it('lets only a signed-in person add a passkey, bound to the storefront host', async () => {
    const path = '/v1/auth/passkey/generate-register-options';
    expect((await new Client(t.http).request('GET', path)).statusCode).toBe(401);
    const options = (await (await signInWithCode(t)).request('GET', path)).json<object>();
    expect(options).toMatchObject({
      rp: { id: 'localhost' },
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
  });

  describe('free tickets', () => {
    it('are claimed without a payment, once, and only by the buyer holding them', async () => {
      const paid = await driver.theatre();
      const draft = await organizer.api('POST', '/v1/events', {
        venueId: paid.venue.id,
        name: 'Open Mic',
        startsAt: '2030-01-15T14:30:00.000Z',
        ticketTypes: [
          {
            name: 'Entry',
            priceMinor: 0,
            currency: 'INR',
            sectionIds: paid.venue.sections.map((section) => section.id),
          },
        ],
      });
      const event = draft.json<{ id: string }>();
      await organizer.api('POST', `/v1/events/${event.id}/publish`);
      const [buyer, stranger] = [await signInWithCode(t), await signInWithCode(t)];
      const body = { generalAdmission: [{ sectionId: paid.venue.sections[1]?.id, quantity: 2 }] };
      const hold = (
        await buyer.request('POST', `${store}/events/${event.id}/holds`, { body })
      ).json<Hold>();

      const checkout = await buyer.request('POST', `${store}/holds/${hold.id}/checkout`, {
        body: { provider: 'razorpay' },
      });
      expect([checkout.statusCode, code(checkout)]).toEqual([422, 'checkout.nothing_to_pay']);
      expect((await stranger.request('POST', `${store}/holds/${hold.id}/claim`)).statusCode).toBe(
        404,
      );

      expect((await buyer.request('POST', `${store}/holds/${hold.id}/claim`)).statusCode).toBe(201);
      expect((await buyer.request('POST', `${store}/holds/${hold.id}/claim`)).statusCode).toBe(409);
      const wallet = (await buyer.request('GET', `${store}/tickets`)).body;
      expect(wallet.match(/Open Mic/g)).toHaveLength(2);
    });

    it('cannot be claimed when they have a price', async () => {
      const buyer = await signInWithCode(t);
      const hold = (await holdFloor(buyer, await driver.theatre())).json<Hold>();
      const claim = await buyer.request('POST', `${store}/holds/${hold.id}/claim`);
      expect([claim.statusCode, code(claim)]).toEqual([422, 'hold.not_free']);
    });
  });

  describe('one hold per buyer and event', () => {
    it('refuses a second hold and names the first, until it is released', async () => {
      const onSale = await driver.theatre();
      const buyer = await signInWithCode(t);
      const hold = (await holdFloor(buyer, onSale)).json<Hold>();

      const second = await holdFloor(buyer, onSale);
      expect(second.statusCode).toBe(409);
      expect(second.json()).toMatchObject({
        code: 'hold.already_active',
        details: { holdId: hold.id },
      });

      expect((await buyer.request('DELETE', `${store}/holds/${hold.id}`)).statusCode).toBe(204);
      expect((await holdFloor(buyer, onSale)).statusCode).toBe(201);
    });

    it('lets only one of several simultaneous requests through', async () => {
      const onSale = await driver.theatre();
      const buyer = await signInWithCode(t);

      const answers = await Promise.all(Array.from({ length: 5 }, () => holdFloor(buyer, onSale)));

      expect(answers.map((res) => res.statusCode).toSorted()).toEqual([201, 409, 409, 409, 409]);
      const winner = answers.find((res) => res.statusCode === 201)?.json<Hold>();
      for (const refused of answers.filter((res) => res.statusCode === 409)) {
        expect(refused.json()).toMatchObject({
          code: 'hold.already_active',
          details: { holdId: winner?.id },
        });
      }
    });

    it('does not count an expired hold, and gives its places back', async () => {
      const onSale = await driver.theatre();
      const buyer = await signInWithCode(t);
      const lapsed = (await holdFloor(buyer, onSale, 3)).json<Hold>();
      t.clock.advance(HOLD_TTL_SECONDS + 1);

      expect((await buyer.request('GET', `${store}/holds/${lapsed.id}`)).json()).toMatchObject({
        status: 'expired',
      });
      expect((await holdFloor(buyer, onSale, 1)).statusCode).toBe(201);
      const [held] = await ownerQuery<{ held: string }>(
        'select sum(held) as held from ga_buckets where event_id = $1',
        [onSale.event.id],
      );
      expect(Number(held?.held)).toBe(1);
    });
  });
});
