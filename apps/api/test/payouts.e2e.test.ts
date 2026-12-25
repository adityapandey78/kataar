import { Client as Database } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import type { Json, PayoutsView } from '@kataar/shared';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { PayoutsService } from '@/modules/payouts/services/payouts.service.js';
import {
  type Checkout,
  CheckoutDriver,
  entriesFor,
  eventually,
  ledgerFor,
  openTestStore,
  type ProviderName,
  type TestStore,
} from '@test/checkout-driver.js';
import { type PublishedEvent, publishedEvent, smallTheatre } from '@test/fixtures.js';
import {
  createOrganizer,
  inviteMember,
  type Organizer,
  ownerQuery,
  signInWithCode,
} from '@test/support.js';

const DAY = 24 * 3600;
const BANK = { holderName: 'Indie Nights', accountNumber: '5010 0012 345678', ifsc: 'hdfc0001234' };
const DETAILS = { ...BANK, legalName: 'Indie Nights LLP', businessType: 'llp', pan: 'ktrpn5678q' };
/** Two seats at 2,500 rupees, less the 2% fee and its GST. */
const SHARE = 2 * 244_100;

describe('payouts (e2e)', () => {
  let store: TestStore;
  let organizer: Organizer;
  let driver: CheckoutDriver;

  beforeAll(async () => {
    store = await openTestStore('payouts');
  });
  afterAll(() => store.close());
  beforeEach(async () => {
    store.fake.refuseTransfers = null;
    organizer = await createOrganizer(store.t, 'payee');
    driver = new CheckoutDriver(store.t, organizer, store.fake);
  });

  const setUp = (body: object = DETAILS, who = organizer) =>
    who.owner.request('POST', '/v1/payout-account', { body });
  const view = async (who = organizer) =>
    (await who.api('GET', '/v1/payouts')).json<Json<PayoutsView>>();
  const runPayouts = () => store.t.app.get(PayoutsService).runNow();
  const sentTo = (who = organizer) => store.fake.transfersTo(who.orgId);
  const statuses = async () => (await view()).payouts.map(({ status }) => status);
  const settled = (status: string) => eventually(statuses, (all) => all[0] === status);
  const accountAtRazorpay = () =>
    [...store.fake.linkedAccounts.values()].find(({ reference }) => reference === organizer.orgId)!;
  /** A payout as a crash leaves it: in the database, and not on its way. */
  const writtenDown = async (amountMinor: number) => {
    const [{ id }] = (await ownerQuery<{ id: string }>(
      "insert into payouts (org_id, provider_account_id, amount_minor, currency, created_at) values ($1, $2, $3, 'INR', now()) returning id",
      [organizer.orgId, accountAtRazorpay().id, amountMinor],
    )) as [{ id: string }];
    return id;
  };
  const move = async (eventId: string, body: object) =>
    (await organizer.owner.request('PUT', `/v1/events/${eventId}/date`, { body })).statusCode;
  const inDays = (days: number) =>
    new Date(store.t.clock.now().getTime() + days * DAY * 1000).toISOString();
  /** Sells two seats of an event. */
  const sellSeatsOf = async (event: PublishedEvent, provider: ProviderName = 'razorpay') => {
    const opened = await driver.openCheckout(provider, event);
    await driver.deliver(driver.buyerPays(opened.checkout));
    await driver.settled(opened.checkout.id, (current) => current.status === 'completed');
    return { checkoutId: opened.checkout.id, eventId: opened.event.event.id };
  };
  /** Of one that starts in `days`. */
  const sell = async (days = 1, provider: ProviderName = 'razorpay') =>
    sellSeatsOf(
      await publishedEvent(organizer.api, smallTheatre, { startsAt: inDays(days) }),
      provider,
    );

  it('pays an event two days after it starts, once, and follows it to the bank', async () => {
    await setUp();
    const { eventId, checkoutId } = await sell(1);
    expect((await view()).upcoming).toMatchObject([{ event: { id: eventId }, amountMinor: SHARE }]);

    store.t.clock.advance(3 * DAY - 60);
    await runPayouts();
    expect((await view()).payouts).toEqual([]);

    store.t.clock.advance(120);
    await Promise.all([runPayouts(), runPayouts()]);
    await settled('sent');
    await runPayouts();
    expect(sentTo()).toMatchObject([{ amount: SHARE, currency: 'INR' }]);
    const during = await view();
    expect(during).toMatchObject({
      upcoming: [],
      payouts: [
        {
          status: 'sent',
          amountMinor: SHARE,
          bankReference: null,
          events: [{ id: eventId, amountMinor: SHARE }],
        },
      ],
    });

    const bankReference = store.fake.bankReceives(sentTo()[0]!.id);
    await runPayouts();
    expect((await view()).payouts).toMatchObject([{ status: 'paid', bankReference }]);
    const ledger = await ledgerFor(checkoutId, during.payouts[0]!.id);
    expect([
      ledger.organizer_payable,
      Object.values(ledger).reduce((sum, balance) => sum + balance, 0),
    ]).toEqual([0, 0]);
  });

  it('sells an event of three days on its second day, and pays it two days after its last', async () => {
    await setUp();
    const endsAt = inDays(4);
    const festival = await publishedEvent(organizer.api, smallTheatre, {
      startsAt: inDays(1),
      endsAt,
      salesEndAt: endsAt,
    });
    const { eventId } = await sellSeatsOf(festival);

    store.t.clock.advance(2.5 * DAY);
    const buyer = await signInWithCode(store.t);
    const standing = {
      generalAdmission: [{ sectionId: festival.venue.sections[1]!.id, quantity: 1 }],
    };
    const hold = () =>
      buyer.request('POST', `/v1/store/${organizer.slug}/events/${eventId}/holds`, {
        body: standing,
      });
    expect(
      (await buyer.request('GET', `/v1/store/${organizer.slug}/events/${eventId}`)).json(),
    ).toMatchObject({ status: 'on_sale', endsAt });
    expect((await hold()).statusCode).toBe(201);
    expect((await view()).upcoming).toMatchObject([
      {
        event: { id: eventId },
        payableAt: new Date(Date.parse(endsAt) + 2 * DAY * 1000).toISOString(),
      },
    ]);

    // Two days after its start it would have been paid out
    store.t.clock.advance(1.4 * DAY);
    await runPayouts();
    expect((await view()).payouts).toEqual([]);
    // What starts later and is over sooner is paid first, and stands first
    const oneEvening = await sell(0.05);
    expect((await view()).upcoming.map(({ event }) => event.id)).toEqual([
      oneEvening.eventId,
      eventId,
    ]);

    store.t.clock.advance(0.2 * DAY);
    expect((await hold()).json()).toMatchObject({ statusCode: 409, code: 'hold.sales_ended' });
    store.t.clock.advance(2 * DAY);
    await runPayouts();
    await settled('sent');
    expect(sentTo()).toMatchObject([{ amount: 2 * SHARE }]);
  });

  it('waits for the new date of an event that was moved', async () => {
    await setUp();
    const { eventId } = await sell(1);
    const startsAt = inDays(8);
    expect(await move(eventId, { startsAt })).toBe(200);
    expect((await view()).upcoming).toMatchObject([
      {
        event: { id: eventId, startsAt },
        payableAt: new Date(Date.parse(startsAt) + 2 * DAY * 1000).toISOString(),
      },
    ]);

    // By its old date it would be paid now
    store.t.clock.advance(3 * DAY + 60);
    await runPayouts();
    expect((await view()).payouts).toEqual([]);
    store.t.clock.advance(7 * DAY);
    await runPayouts();
    await settled('sent');
    expect(sentTo()).toMatchObject([{ amount: SHARE }]);
  });

  it('pays nothing sooner for an event that is moved closer, or whose last day is moved closer', async () => {
    await setUp();
    const night = await sell(60);
    const festival = await sellSeatsOf(
      await publishedEvent(organizer.api, smallTheatre, {
        startsAt: inDays(60),
        endsAt: inDays(63),
      }),
    );
    const [soon, overBefore, lastDay] = [inDays(2), inDays(60), inDays(63)];
    expect(await move(night.eventId, { startsAt: soon })).toBe(200);
    // Twice, so that the end in between is not what counts
    expect(await move(festival.eventId, { startsAt: soon, endsAt: inDays(4) })).toBe(200);
    expect(await move(festival.eventId, { startsAt: inDays(2.5), endsAt: inDays(2.6) })).toBe(200);
    const due = (iso: string) => Date.parse(iso) + 2 * DAY * 1000;
    const { upcoming } = await view();
    expect(upcoming.map(({ event }) => event.id)).toEqual([night.eventId, festival.eventId]);
    for (const [n, over] of [overBefore, lastDay].entries()) {
      expect(Math.abs(Date.parse(upcoming[n]!.payableAt) - due(over))).toBeLessThan(60_000);
    }

    store.t.clock.advance(5 * DAY);
    await runPayouts();
    expect((await view()).payouts).toEqual([]);
    store.t.clock.advance(57 * DAY + 600);
    await runPayouts();
    await settled('sent');
    expect(sentTo()).toMatchObject([{ amount: SHARE }]);
    expect((await view()).payouts).toMatchObject([{ events: [{ id: night.eventId }] }]);
  });

  it('pays several events together, and takes a late refund from the next payout', async () => {
    await setUp();
    const first = await sell(1);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    await settled('sent');

    await driver.refund(first.checkoutId);
    await runPayouts();
    expect(await statuses()).toEqual(['sent']);
    expect((await view()).upcoming).toMatchObject([
      { event: { id: first.eventId }, amountMinor: -SHARE },
    ]);

    await sell(1);
    await sell(1);
    await sell(1);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    await eventually(
      () => sentTo().length,
      (count) => count === 2,
    );
    expect(sentTo()[1]).toMatchObject({ amount: 2 * SHARE });
    expect((await view()).payouts[0]!.events).toHaveLength(4);
    expect((await view()).upcoming).toEqual([]);
  });

  it('keeps the money of an event that Kataar has stopped, and pays the others, until it is settled', async () => {
    await setUp();
    const stopped = await sell(1);
    const other = await sell(1);
    const rulings = store.t.app.get(ModerationService);
    await rulings.stopSales(stopped.eventId, 'We are asking the venue.');
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    await settled('sent');
    expect(await view()).toMatchObject({
      upcoming: [{ event: { id: stopped.eventId }, amountMinor: SHARE, stopped: true }],
      payouts: [{ events: [{ id: other.eventId }] }],
    });

    await rulings.liftStop(stopped.eventId);
    store.t.clock.advance(DAY);
    await runPayouts();
    expect(
      await eventually(
        () => sentTo().length,
        (count) => count === 2,
      ),
    ).toBe(2);
    expect((await view()).upcoming).toEqual([]);
  });

  it('gives whoever was paying when an event was stopped their tickets, keeps their money here, and tells them', async () => {
    await setUp();
    const { event, venue } = await publishedEvent(organizer.api, smallTheatre, {
      startsAt: inDays(1),
    });
    const eventId = event.id;
    const buyer = await signInWithCode(store.t);
    const address = `/v1/store/${organizer.slug}`;
    const hold = (
      await buyer.request('POST', `${address}/events/${eventId}/holds`, {
        body: { generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 2 }] },
      })
    ).json<{ id: string }>();
    const checkout = (
      await buyer.request('POST', `${address}/holds/${hold.id}/checkout`, {
        body: { provider: 'razorpay' },
      })
    ).json<Checkout>();
    await store.t.app.get(ModerationService).stopSales(eventId, 'We are asking the venue.');
    await driver.deliver(driver.buyerPays(checkout));
    await driver.settled(checkout.id, (current) => current.status === 'completed');
    expect((await view()).upcoming).toMatchObject([{ event: { id: eventId }, stopped: true }]);
    expect(
      await ownerQuery("select kind from mail_queue where event_id = $1 and kind like 'holder.%'", [
        eventId,
      ]),
    ).toEqual([{ kind: 'holder.stopped' }]);
  });

  it('lets nobody begin to pay for an event that is stopped, and lets a stop wait for a booking that is being written', async () => {
    const { event, venue } = await publishedEvent(organizer.api, smallTheatre, {
      startsAt: inDays(1),
    });
    const buyer = await signInWithCode(store.t);
    const address = `/v1/store/${organizer.slug}`;
    const hold = (
      await buyer.request('POST', `${address}/events/${event.id}/holds`, {
        body: { generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 2 }] },
      })
    ).json<{ id: string }>();
    const booking = new Database({ connectionString: inject('ownerDatabaseUrl') });
    await booking.connect();
    try {
      await booking.query('begin');
      await booking.query('select 1 from events where id = $1 for key share', [event.id]);
      const stopping = store.t.app
        .get(ModerationService)
        .stopSales(event.id, 'We are asking the venue.');
      await vi.waitFor(async () => {
        const { rows } = await booking.query(
          'select 1 from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))',
        );
        expect(rows).not.toHaveLength(0);
      }, 5_000);
      await booking.query('commit');
      await stopping;
    } finally {
      await booking.end();
    }
    expect(
      (
        await buyer.request('POST', `${address}/holds/${hold.id}/checkout`, {
          body: { provider: 'razorpay' },
        })
      ).json(),
    ).toMatchObject({ statusCode: 409, code: 'hold.event_stopped' });
    expect(await ownerQuery('select 1 from checkouts where hold_id = $1', [hold.id])).toEqual([]);
  });

  it('holds back a payout already written down when one of its events is stopped', async () => {
    await setUp();
    const { eventId } = await sell(1);
    store.t.clock.advance(3 * DAY);
    const id = await writtenDown(SHARE);
    await ownerQuery(
      'insert into payout_lines (org_id, payout_id, event_id, amount_minor) values ($1, $2, $3, $4)',
      [organizer.orgId, id, eventId, SHARE],
    );
    const rulings = store.t.app.get(ModerationService);
    await rulings.stopSales(eventId, 'We are asking the venue.');
    await runPayouts();
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect([sentTo(), await statuses()]).toEqual([[], ['pending']]);

    await rulings.liftStop(eventId);
    await settled('sent');
    expect(sentTo()).toHaveLength(1);
  });

  it('takes the refunds of a stopped event from the next payout, and does not hold that one back', async () => {
    await setUp();
    const stopped = await sell(1);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    await settled('sent');
    await sell(1);
    await sell(1);
    await store.t.app.get(ModerationService).stopSales(stopped.eventId, 'We are asking the venue.');
    await driver.refund(stopped.checkoutId);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    expect(
      await eventually(
        () => sentTo().length,
        (count) => count === 2,
      ),
    ).toBe(2);
    expect(sentTo()[1]).toMatchObject({ amount: SHARE });
  });

  it('pays nothing out for a cancelled event, also when some of its orders are still to be given back', async () => {
    await setUp();
    const [off, halfway, goesAhead] = [await sell(1), await sell(1), await sell(1)];
    const cancel = (eventId: string) =>
      organizer.owner.request('POST', `/v1/events/${eventId}/cancel`);
    expect((await cancel(off.eventId)).statusCode).toBe(202);
    await eventually(
      () => driver.getCheckout(off.checkoutId),
      ({ status }) => status !== 'completed',
    );
    // As it is when its refunds have not begun
    await ownerQuery("update events set status = 'closed', cancelled_at = now() where id = $1", [
      halfway.eventId,
    ]);
    expect((await view()).upcoming.map(({ event }) => event.id)).toEqual([goesAhead.eventId]);

    store.t.clock.advance(3 * DAY);
    await runPayouts();
    await settled('sent');
    expect(sentTo()).toMatchObject([{ amount: SHARE }]);
    // What has been paid out is over, and is not cancelled any more
    expect((await cancel(goesAhead.eventId)).json()).toMatchObject({
      statusCode: 409,
      code: 'event.over',
    });
  });

  it('takes what a cancelled event has been paid already from the next payout', async () => {
    await setUp();
    const paidOut = await sell(1);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    await settled('sent');
    // A pass that names no end is paid out before its last date, and can still be cancelled then
    await ownerQuery("update events set status = 'closed', cancelled_at = now() where id = $1", [
      paidOut.eventId,
    ]);
    await driver.refund(paidOut.checkoutId);
    expect((await view()).upcoming).toMatchObject([
      { event: { id: paidOut.eventId }, amountMinor: -SHARE },
    ]);

    await sell(1);
    await sell(1);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    expect(
      await eventually(
        () => sentTo().length,
        (count) => count === 2,
      ),
    ).toBe(2);
    expect(sentTo()[1]).toMatchObject({ amount: SHARE });
  });

  it('owes the money again when Razorpay refuses, and pays it the next day', async () => {
    await setUp();
    await sell(1);
    store.t.clock.advance(3 * DAY);
    store.fake.refuseTransfers = 'Insufficient balance';
    await runPayouts();
    await settled('failed');
    const failed = (await view()).payouts[0]!;
    expect((await entriesFor(failed.id)).toSorted()).toEqual(['payout', 'payout_returned']);
    expect((await view()).upcoming).toMatchObject([{ amountMinor: SHARE }]);

    store.fake.refuseTransfers = null;
    await runPayouts();
    await settled('sent');
    expect(await statuses()).toEqual(['sent', 'failed']);
    expect(sentTo()).toHaveLength(1);
  });

  it('sends one that a crash left written down but never sent', async () => {
    await setUp();
    const { eventId } = await sell(1);
    store.t.clock.advance(3 * DAY);
    const id = await writtenDown(SHARE);
    await ownerQuery(
      'insert into payout_lines (org_id, payout_id, event_id, amount_minor) values ($1, $2, $3, $4)',
      [organizer.orgId, id, eventId, SHARE],
    );

    await runPayouts();
    await settled('sent');
    expect(sentTo()).toHaveLength(1);
  });

  it('pays nothing without an account, or while Razorpay is still checking it', async () => {
    await sell(1);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    expect(await statuses()).toEqual([]);

    store.fake.activation = 'under_review';
    await setUp();
    store.fake.activation = 'activated';
    expect((await view()).account?.status).toBe('checking');
    store.t.clock.advance(2 * DAY);
    accountAtRazorpay().activation = 'activated';
    await runPayouts();
    await settled('sent');
    expect((await view()).account?.status).toBe('active');
  });

  it('pays nothing for a day after the bank account changes, and tells every owner', async () => {
    await setUp();
    await sell(1);
    store.t.clock.advance(3 * DAY);
    const res = await organizer.owner.request('PUT', '/v1/payout-account/bank', {
      body: { ...BANK, accountNumber: '99990000111122' },
    });
    expect(res.statusCode).toBe(204);
    expect(store.t.mail.sent.filter(({ text }) => text.includes('ending in 1122'))).toHaveLength(1);

    await runPayouts();
    expect(await statuses()).toEqual([]);
    store.t.clock.advance(DAY);
    await runPayouts();
    await settled('sent');
    expect((await view()).account).toMatchObject({
      holderName: 'Indie Nights',
      accountLast4: '1122',
    });
  });

  it('holds back a payout already written down when the bank account changes', async () => {
    await setUp();
    await sell(1);
    store.t.clock.advance(3 * DAY);
    await writtenDown(SHARE);
    await organizer.owner.request('PUT', '/v1/payout-account/bank', {
      body: { ...BANK, accountNumber: '99990000111122' },
    });

    await runPayouts();
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect([sentTo(), await statuses()]).toEqual([[], ['pending']]);
    // Within the quick retries of the same workflow
    store.t.clock.advance(DAY);
    await settled('sent');
    expect(sentTo()).toHaveLength(1);
  });

  it('tells the owners and writes down who asked, also when the answer to a bank change is lost', async () => {
    await setUp();
    store.fake.failNext(503);
    const res = await organizer.owner.request('PUT', '/v1/payout-account/bank', {
      body: { ...BANK, accountNumber: '99990000333344' },
    });
    expect(res.json()).toMatchObject({ code: 'payouts.provider_unavailable' });
    expect(store.t.mail.sent.filter(({ text }) => text.includes('ending in 3344'))).toHaveLength(1);
    const audit = (await organizer.owner.request('GET', '/v1/audit-events?limit=100')).json<{
      data: { action: string }[];
    }>();
    expect(audit.data.map(({ action }) => action)).toContain('payout_account.change_requested');
  });

  it('notices an account Razorpay stops paying, whatever is wrong with an older payout', async () => {
    await setUp();
    await sell(1);
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    await settled('sent');
    await ownerQuery("update payouts set provider_transfer_id = 'trf_gone' where org_id = $1", [
      organizer.orgId,
    ]);
    accountAtRazorpay().activation = 'suspended';
    await runPayouts();
    expect((await view()).account?.status).toBe('needs_attention');
  });

  it('leaves out what Stripe took', async () => {
    await setUp();
    await sell(1, 'stripe');
    store.t.clock.advance(3 * DAY);
    await runPayouts();
    expect(await view()).toMatchObject({
      upcoming: [],
      payouts: [],
      elsewhere: [{ currency: 'INR', amountMinor: SHARE }],
    });
  });

  it('gives Razorpay the details and keeps none of them', async () => {
    expect((await setUp()).statusCode).toBe(204);
    expect(accountAtRazorpay().details).toMatchObject({
      legal_info: { pan: 'KTRPN5678Q' },
      settlement_accounts: [
        { bank_account: { account_number: '50100012345678', code: 'HDFC0001234' } },
      ],
    });

    const tables = await ownerQuery<{ name: string }>(
      "select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    );
    for (const { name } of tables) {
      const [{ found }] = (await ownerQuery<{ found: string }>(
        `select count(*) as found from "${name}" as row where row::text ~ 'KTRPN5678Q|50100012345678'`,
      )) as [{ found: string }];
      expect([name, Number(found)]).toEqual([name, 0]);
    }
  });

  it('says what is wrong with the details, and changes nothing', async () => {
    for (const wrong of [
      { pan: 'KTRPN' },
      { ifsc: 'HDFC1001234' },
      { accountNumber: '12' },
      { businessType: 'circus' },
      { legalName: '  ' },
    ]) {
      expect((await setUp({ ...DETAILS, ...wrong })).statusCode).toBe(400);
    }
    store.fake.failNext(400);
    const refused = await setUp();
    expect(refused.json()).toMatchObject({
      statusCode: 422,
      code: 'payout_account.refused',
      details: { reason: expect.stringMatching(/[^.]$/) },
    });
    store.fake.failNext(503);
    expect((await setUp()).json()).toMatchObject({ code: 'payouts.provider_unavailable' });
    expect((await view()).account).toBeNull();
    expect(
      (await organizer.owner.request('PUT', '/v1/payout-account/bank', { body: BANK })).json(),
    ).toMatchObject({ code: 'payout_account.missing' });
    expect((await setUp()).statusCode).toBe(204);
    expect((await setUp()).json()).toMatchObject({ code: 'payout_account.exists' });
  });

  it('lets only an owner say where the money goes, and shows nobody another organization', async () => {
    const admin = await inviteMember(store.t, organizer, 'admin');
    expect((await admin.request('POST', '/v1/payout-account', { body: DETAILS })).statusCode).toBe(
      403,
    );
    expect((await organizer.api('POST', '/v1/payout-account', DETAILS)).statusCode).toBe(403);
    await setUp();
    await sell(1);
    const other = await createOrganizer(store.t, 'stranger');
    expect(await view(other)).toEqual({
      now: expect.any(String),
      account: null,
      upcoming: [],
      payouts: [],
      elsewhere: [],
    });
  });
});
