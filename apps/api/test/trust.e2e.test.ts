import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AuditLog,
  Discovery,
  EventDetails,
  EventSetup,
  Json,
  OnSaleOverview,
  OrganizerProfile,
  Shelves,
  ShowList,
  ShowSales,
  Suggestions,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MailService } from '@/common/mail/mail.service.js';
import type { MailMessage } from '@/common/types/mail.js';
import { ENV } from '@/config/env.js';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { FiguresService } from '@/modules/discover/services/figures.service.js';
import { GreetingsService } from '@/modules/greetings/services/greetings.service.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';
import { EventReportsService } from '@/modules/trust/services/event-reports.service.js';
import { readCommand } from '@/operator/domain/command.js';
import { OperatorService } from '@/operator/services/operator.service.js';
import { WorkerModule } from '@/worker/worker.module.js';
import { eventually } from '@test/checkout-driver.js';
import { type PublishedEvent, publishedEvent, smallTheatre, standingClub } from '@test/fixtures.js';
import {
  Client,
  createOrganizer,
  createTestApp,
  FlakyMail,
  inviteMember,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  testEnv,
  uniqueEmail,
} from '@test/support.js';

const HELP = 'help@kataar.test';
const FREE = 0;
const WHO: OrganizerProfile = {
  legalName: 'Lantern Events Private Limited',
  address: '4, Lamp Street, Mumbai 400001',
  email: 'hello@lantern.test',
  phone: '+91 22 5550 0100',
  gstin: null,
};

describe('trust', () => {
  let t: TestApp;
  let operator: OperatorService;
  let workers: INestApplicationContext[] = [];
  const mail = new FlakyMail();

  beforeAll(async () => {
    // Enough for these tests, and it turns the limits on
    t = await createTestApp([], { RATE_LIMIT_PER_MINUTE: 1_000_000 });
    const the = <T>(token: abstract new (...args: never[]) => T) =>
      t.app.get(token, { strict: false });
    // On the services of this app, since a process can hold the engine for workflows once. `operator.e2e.test.ts` starts the real one
    operator = new OperatorService(
      t.app.get(DB),
      testEnv(),
      the(TenantDb),
      the(ChecksService),
      the(EventReportsService),
      the(ModerationService),
      the(GreetingsService),
      the(FiguresService),
      t.clock,
    );
    // Without Kafka it sends our own mails and does nothing else
    const start = () =>
      Test.createTestingModule({ imports: [WorkerModule] })
        .overrideProvider(ENV)
        .useValue(testEnv())
        .overrideProvider(CLOCK)
        .useValue(t.clock)
        .overrideProvider(MailService)
        .useValue(mail)
        .compile();
    // Two, since what is promised once must hold with several
    workers = await Promise.all([start(), start()]);
    await Promise.all(workers.map((worker) => worker.init()));
  }, 60_000);

  afterAll(async () => {
    await Promise.all([...workers, t?.app].map((app) => app?.close()));
  });

  /** As it is typed on our server. */
  const kataar = (...words: string[]) => {
    const command = readCommand(words);
    if (!command) {
      throw new Error(`Not a command: ${words.join(' ')}`);
    }
    return operator.run(command);
  };
  const get = async <T>(url: string) =>
    (await new Client(t.http).request('GET', url)).json<Json<T>>();
  const titled = (subject: string | RegExp) => (message: MailMessage) =>
    typeof subject === 'string' ? message.subject === subject : subject.test(message.subject);
  const mailed = (to: string, subject: string | RegExp) =>
    eventually(async () =>
      mail.sent.find((message) => message.to.split(', ').includes(to) && titled(subject)(message))!,
    );
  /** Every mail that was asked for has gone out, or was not worth sending any more. */
  const quiet = (orgId: string) =>
    eventually(
      () => ownerQuery('select kind from mail_queue where org_id = $1', [orgId]),
      (left) => left.length === 0,
    ).then((left) => expect(left).toEqual([]));
  const emailOf = async ({ orgId }: Organizer) =>
    (
      await ownerQuery<{ email: string }>(
        `select email from "user" join member on user_id = "user".id where organization_id = $1 and role = 'owner'`,
        [orgId],
      )
    )[0]!.email;
  const city = () => `Town ${uniqueEmail('x').slice(2, 10)}`;
  const found = async (place: string) =>
    (await get<Discovery>(`/v1/discover?city=${encodeURIComponent(place)}`)).events.map(
      ({ id }) => id,
    );
  const forget = () => t.clock.advance(16);

  const selling = async (
    {
      approved = true,
      place = city(),
      ...event
    }: { approved?: boolean; place?: string } & Record<string, unknown> = {},
    { price = FREE, batches = [] as object[] } = {},
  ) => {
    const organizer = await createOrganizer(t, 'trust');
    await organizer.owner.request('PUT', '/v1/organizer-profile', { body: WHO });
    const published = await publishedEvent(
      organizer.api,
      { ...smallTheatre, city: place },
      event,
      price,
      batches,
    );
    if (approved) {
      await kataar('approve', organizer.slug);
    }
    return {
      organizer,
      place,
      ...published,
      address: `/v1/store/${organizer.slug}/events/${published.event.id}`,
    };
  };
  const read = async (organizer: Organizer, { id }: PublishedEvent['event']) =>
    (await organizer.api('GET', `/v1/events/${id}`)).json<Json<EventSetup>>();
  const floorOf = ({ venue }: Pick<PublishedEvent, 'venue'>) => venue.sections.at(-1)!.id;
  /** Takes places on the floor, which cost nothing. */
  const holderOf = async (
    show: Pick<PublishedEvent, 'venue'> & { address: string },
    quantity = 2,
  ) => {
    const email = uniqueEmail('holder');
    const buyer = await signInWithCode(t, email);
    const hold = await buyer.request('POST', `${show.address}/holds`, {
      body: { generalAdmission: [{ sectionId: floorOf(show), quantity }] },
    });
    expect(hold.statusCode).toBe(201);
    const { id } = hold.json<{ id: string }>();
    const claim = () =>
      buyer.request('POST', `${show.address.replace(/\/events\/.*/, '')}/holds/${id}/claim`);
    return { email, buyer, claim, id };
  };

  describe('the check of an organizer', () => {
    it('stands before Explore, and not before their own link', async () => {
      const { organizer, place, event, address } = await selling({
        approved: false,
        name: 'Zanzibar Lanterns',
      });
      const everywhere = async () => {
        const query = `city=${encodeURIComponent(place)}`;
        const [list, shelves, suggested, overview] = await Promise.all([
          found(place),
          get<Shelves>(`/v1/discover/shelves?${query}`),
          get<Suggestions>('/v1/discover/suggestions?q=zanzibar'),
          get<OnSaleOverview>('/v1/discover/overview'),
        ]);
        return [
          list.includes(event.id),
          JSON.stringify(shelves).includes(event.id),
          JSON.stringify(suggested).includes(event.id),
          JSON.stringify(overview).includes(event.id),
        ];
      };
      expect(await everywhere()).toEqual([false, false, false, false]);
      expect((await get<EventDetails>(address)).status).toBe('on_sale');
      expect((await read(organizer, event)).explore).toEqual({ state: 'waiting', reason: null });

      await kataar('approve', organizer.slug);
      forget();
      const [list, , suggested, overview] = await everywhere();
      expect([list, suggested, overview]).toEqual([true, true, true]);
      expect((await read(organizer, event)).explore).toEqual({ state: 'shown', reason: null });
    });

    it('is asked for once, tells the owners and Kataar, and the yes counts for every later event', async () => {
      const { organizer, event, place } = await selling({ approved: false, name: 'First Light' });
      const owner = await emailOf(organizer);
      const asked = await mailed(owner, 'We are checking your store');
      expect(asked).toMatchObject({
        replyTo: HELP,
        text: expect.stringContaining(`/${organizer.slug}/events/${event.id}`),
      });
      expect(asked.text).toContain(WHO.phone);
      const ours = (
        await eventually(async () =>
          mail.sent.find(
            (message) =>
              message.to === HELP &&
              message.subject === 'Waits for a check: trust org' &&
              message.text.includes(organizer.slug),
          )!,
        )
      ).text;
      expect(ours).toContain(WHO.legalName);
      expect(ours).toContain(`pnpm operator approve ${organizer.slug}`);
      expect(await kataar('list')).toContain(organizer.slug);

      await kataar('approve', organizer.slug);
      await kataar('approve', organizer.slug);
      await mailed(owner, 'You are on Explore');
      const second = await publishedEvent(
        organizer.api,
        { ...smallTheatre, city: place },
        { name: 'Second Light' },
      );
      await quiet(organizer.orgId);
      expect(mail.sent.filter(({ to }) => to === owner).map(({ subject }) => subject)).toEqual([
        'We are checking your store',
        'You are on Explore',
      ]);
      forget();
      expect(await found(place)).toEqual(expect.arrayContaining([event.id, second.event.id]));
      expect(await kataar('list')).not.toContain(organizer.slug);
    });

    it('says in its own words what is missing, and can be taken back', async () => {
      const { organizer, event, place } = await selling();
      await kataar('not-yet', organizer.slug, 'Nobody', 'answered', '+91 22 5550 0100.');
      forget();
      expect(await found(place)).toEqual([]);
      expect((await read(organizer, event)).explore).toEqual({
        state: 'not_yet',
        reason: 'Nobody answered +91 22 5550 0100.',
      });
      expect(
        (await mailed(await emailOf(organizer), 'Not on Explore yet: one thing is missing')).text,
      ).toContain('Nobody answered +91 22 5550 0100.');
      const activity = (await organizer.owner.request('GET', '/v1/audit-events')).json<
        Json<AuditLog>
      >();
      expect(activity.data.map(({ action, actor }) => [action, actor.type])).toEqual(
        expect.arrayContaining([
          ['organization.checked', 'system'],
          ['organization.check_open', 'system'],
        ]),
      );
    });

    it('is looked at again when they have become somebody else', async () => {
      const { organizer } = await selling();
      await quiet(organizer.orgId);
      const ours = () =>
        mail.sent.filter(
          ({ to, text }) =>
            to === HELP &&
            text.includes(`not-yet ${organizer.slug}`) &&
            text.includes('changed its name'),
        );
      await organizer.owner.request('PUT', '/v1/organizer-profile', {
        body: { ...WHO, address: '5, Lamp Street, Mumbai 400001' },
      });
      await quiet(organizer.orgId);
      expect(ours()).toEqual([]);
      await organizer.owner.request('PUT', '/v1/organizer-profile', {
        body: { ...WHO, legalName: 'Sunburn Festival Limited' },
      });
      await eventually(() => ours().length === 1);
      expect(ours()[0]!.text).toContain('Sunburn Festival Limited');
      const renamed = await organizer.owner.request('POST', '/v1/auth/organization/update', {
        body: { organizationId: organizer.orgId, data: { name: 'Sunburn' } },
      });
      expect(renamed.statusCode).toBe(200);
      expect(
        await eventually(
          () => ours().length,
          (count) => count === 2,
        ),
      ).toBe(2);
    });

    it('needs to know who sells', async () => {
      const organizer = await createOrganizer(t, 'nameless');
      await publishedEvent(organizer.api);
      await expect(kataar('approve', organizer.slug)).rejects.toMatchObject({
        code: 'check.no_profile',
      });
      expect((await mailed(await emailOf(organizer), 'We are checking your store')).text).toContain(
        '/dashboard/settings',
      );
    });

    it('is not asked for by an event that stays off Explore', async () => {
      const organizer = await createOrganizer(t, 'private');
      const { event } = await publishedEvent(organizer.api, smallTheatre, { onExplore: false });
      expect((await read(organizer, event)).explore.state).toBe('off');
      expect(
        await ownerQuery('select 1 from organizer_checks where org_id = $1', [organizer.orgId]),
      ).toEqual([]);
      // The wish can change at any time, and then it is
      const on = await organizer.api('PUT', `/v1/events/${event.id}/explore`, { onExplore: true });
      expect(on.json<Json<EventSetup>>().explore.state).toBe('waiting');
      expect(
        await ownerQuery('select state from organizer_checks where org_id = $1', [organizer.orgId]),
      ).toEqual([{ state: 'waiting' }]);
    });
  });

  describe('Explore, off and on', () => {
    it('is the wish of the organizer, whose page and sales go on', async () => {
      const { organizer, event, place, address } = await selling();
      expect(
        (await organizer.api('PUT', `/v1/events/${event.id}/explore`, { onExplore: false }))
          .statusCode,
      ).toBe(200);
      forget();
      expect(await found(place)).toEqual([]);
      expect((await get<EventDetails>(address)).status).toBe('on_sale');
      const staff = await inviteMember(t, organizer);
      expect(
        (
          await staff.request('PUT', `/v1/events/${event.id}/explore`, {
            body: { onExplore: true },
          })
        ).statusCode,
      ).toBe(403);
      const stranger = await createOrganizer(t, 'stranger');
      expect(
        (await stranger.api('PUT', `/v1/events/${event.id}/explore`, { onExplore: true }))
          .statusCode,
      ).toBe(404);
    });

    it('is also the decision of Kataar, which the organizer cannot undo and strangers are not told', async () => {
      const { organizer, event, place, address } = await selling();
      await kataar('off-explore', event.id, 'The venue does not know about it.');
      await organizer.api('PUT', `/v1/events/${event.id}/explore`, { onExplore: false });
      await organizer.api('PUT', `/v1/events/${event.id}/explore`, { onExplore: true });
      forget();
      expect(await found(place)).toEqual([]);
      const sales = (await organizer.api('GET', `/v1/events/${event.id}/sales`)).json<
        Json<ShowSales>
      >();
      expect(sales.show.explore).toEqual({
        state: 'taken_off',
        reason: 'The venue does not know about it.',
      });
      const page = await get<EventDetails>(address);
      expect(page).toMatchObject({ status: 'on_sale', stopped: false });
      expect(JSON.stringify(page)).not.toContain('venue does not know');
      await mailed(await emailOf(organizer), 'Opening Night is off Explore for now');

      await kataar('on-explore', event.id);
      forget();
      expect(await found(place)).toEqual([event.id]);
      await mailed(await emailOf(organizer), 'Opening Night is back on Explore');
    });

    it('gives nobody a reason that was taken back before the mail went out', async () => {
      const { organizer, event } = await selling();
      await quiet(organizer.orgId);
      const owner = await emailOf(organizer);
      mail.failures.set(owner, [new Error('connect ECONNREFUSED')]);
      await kataar('off-explore', event.id, 'By mistake.');
      await eventually(() => mail.failures.get(owner)!.length === 0);
      await kataar('on-explore', event.id);
      t.clock.advance(60);
      await quiet(organizer.orgId);
      expect(mail.to(owner)).toContain('Opening Night is back on Explore');
      expect(mail.to(owner)).not.toContain('Opening Night is off Explore for now');
    });

    it('stays off when a form that does not know of it saves the draft', async () => {
      const organizer = await createOrganizer(t, 'old-form');
      const venue = (await organizer.api('POST', '/v1/venues', standingClub(10))).json<
        PublishedEvent['venue']
      >();
      const draft = {
        venueId: venue.id,
        name: 'Not for all',
        startsAt: '2030-01-15T14:30:00.000Z',
        ticketTypes: [
          { name: 'Floor', priceMinor: 100, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
        ],
      };
      const saved = (
        await organizer.api('POST', '/v1/events', { ...draft, onExplore: false })
      ).json<Json<EventSetup>>();
      const changed = await organizer.api('PUT', `/v1/events/${saved.id}`, {
        ...draft,
        name: 'Not for everybody',
        version: saved.version,
      });
      expect(changed.json()).toMatchObject({ name: 'Not for everybody', onExplore: false });
    });
  });

  describe('a mail of ours', () => {
    it('does not wait for the lease of another, whatever plan Postgres makes', async () => {
      const { organizer, event } = await selling();
      await quiet(organizer.orgId);
      // Then it reads the queue again for each mail, instead of remembering the one it took
      await ownerQuery('analyze mail_queue');
      const owner = await emailOf(organizer);
      await kataar('off-explore', event.id, 'One.');
      await kataar('move', event.id, 'treks');
      await kataar('stop', event.id, 'Three.');
      await quiet(organizer.orgId);
      expect(mail.to(owner)).toEqual(
        expect.arrayContaining([
          'Opening Night is off Explore for now',
          'We have stopped the sales of Opening Night',
        ]),
      );
    });

    it('goes to the owners, and keeps what they chose as a name on one line', async () => {
      const { organizer, event } = await selling({ name: 'Moon\nrise\u001b[2J' });
      const staff = uniqueEmail('gate');
      await inviteMember(t, organizer, 'gate_staff', staff);
      await kataar('stop', event.id, 'We are asking the venue.');
      expect(
        (await mailed(await emailOf(organizer), 'We have stopped the sales of Moon rise [2J')).to,
      ).not.toContain(staff);
      await quiet(organizer.orgId);
      expect(mail.to(staff).filter((subject) => subject.includes('stopped'))).toEqual([]);
    });

    it('waits while the mail server is down, and goes out once', async () => {
      const { organizer, event } = await selling();
      await quiet(organizer.orgId);
      const owner = await emailOf(organizer);
      const down = new Error('connect ECONNREFUSED');
      mail.failures.set(owner, [down, down]);
      await kataar('off-explore', event.id, 'We are asking the venue.');
      const arrived = () =>
        mail.to(owner).filter((subject) => subject.includes('off Explore for now'));
      await eventually(async () => {
        t.clock.advance(60);
        return arrived().length > 0;
      });
      await quiet(organizer.orgId);
      expect([arrived().length, mail.failures.get(owner)]).toEqual([1, []]);
    });

    it('is given up at once for an address that does not exist', async () => {
      const { organizer, event } = await selling();
      await quiet(organizer.orgId);
      const owner = await emailOf(organizer);
      mail.failures.set(owner, [
        Object.assign(new Error('550 no such user'), { responseCode: 550, command: 'RCPT TO' }),
      ]);
      await kataar('off-explore', event.id, 'We are asking the venue.');
      await quiet(organizer.orgId);
      expect(mail.to(owner)).not.toContain('Opening Night is off Explore for now');
    });
  });

  describe('a new date', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const moving = async (show: Awaited<ReturnType<typeof selling>>, days: number) => {
      const { startsAt } = await read(show.organizer, show.event);
      return show.organizer.owner.request('PUT', `/v1/events/${show.event.id}/date`, {
        body: { startsAt: new Date(Date.parse(startsAt) + days * DAY).toISOString() },
      });
    };
    const toldOf = (email: string) =>
      mail.sent.filter(({ to, subject }) => to === email && subject === 'Moonrise has a new date');

    it('is told to every buyer once, with several workers and a mail server that fails in between', async () => {
      const show = await selling({ name: 'Moonrise' });
      const [one, two, without] = [
        await holderOf(show),
        await holderOf(show, 1),
        await holderOf(show),
      ];
      await one.claim();
      await two.claim();
      const down = new Error('connect ECONNREFUSED');
      mail.failures.set(one.email, [down, down]);
      expect((await moving(show, 7)).statusCode).toBe(200);
      await eventually(async () => {
        t.clock.advance(60);
        return toldOf(one.email).length > 0;
      });
      await quiet(show.organizer.orgId);
      expect([one, two, without].map(({ email }) => toldOf(email).length)).toEqual([1, 1, 0]);
      const { text, replyTo } = toldOf(one.email)[0]!;
      expect(replyTo).toBe(HELP);
      expect(text).toMatch(/It was: Tuesday,? 15 January 2030/);
      expect(text).toMatch(/It is now: Tuesday,? 22 January 2030/);
      expect(text).toContain('Your 2 tickets are good for the new date');
      expect(text).toContain('Give your tickets back in My tickets by');
    });

    it('is told once to an address left at the box office, however many orders it has', async () => {
      const show = await selling({ name: 'Moonrise' });
      const at = uniqueEmail('door');
      for (const buyerEmail of [at, at.toUpperCase()]) {
        const { id } = (
          await show.organizer.api('POST', `/v1/events/${show.event.id}/holds`, {
            generalAdmission: [{ sectionId: show.venue.sections[1]!.id, quantity: 1 }],
          })
        ).json<{ id: string }>();
        expect(
          (
            await show.organizer.api('POST', `/v1/holds/${id}/confirm`, {
              paidBy: 'cash',
              buyerEmail,
            })
          ).statusCode,
        ).toBe(200);
      }
      expect((await moving(show, 7)).statusCode).toBe(200);
      await quiet(show.organizer.orgId);
      const told = mail.sent.filter(
        ({ to, subject }) => to.toLowerCase() === at && subject === 'Moonrise has a new date',
      );
      expect(told).toHaveLength(1);
      expect(told[0]!.text).toContain('Your 2 tickets are good for the new date');
      // Kataar never had their money, so they are sent to whoever has it
      expect(told[0]!.text).toContain(WHO.email);
      expect(told[0]!.text).not.toContain('/tickets');
    });

    it('is told by the next worker when one dies with the mail in its hands', async () => {
      const show = await selling({ name: 'Moonrise' });
      const holder = await holderOf(show);
      await holder.claim();
      const server = Promise.withResolvers<void>();
      mail.stuck.set(holder.email, server.promise);
      await moving(show, 7);
      // One of the two workers has it, and waits for a mail server that does not answer
      await eventually(async () => !mail.stuck.has(holder.email));
      const [taken] = await ownerQuery<{ due_at: Date; tries: number }>(
        'select due_at, tries from mail_queue where org_id = $1',
        [show.organizer.orgId],
      );
      expect(taken!.tries).toBe(1);
      expect(taken!.due_at.getTime() - t.clock.now().getTime()).toBeGreaterThan(14 * 60_000);
      expect(toldOf(holder.email)).toEqual([]);
      t.clock.advance(15 * 60 + 1);
      await quiet(show.organizer.orgId);
      expect(toldOf(holder.email)).toHaveLength(1);
      // The first one is told that its connection is gone, and has nothing left to do
      server.reject(new Error('read ECONNRESET'));
      await quiet(show.organizer.orgId);
      expect(toldOf(holder.email)).toHaveLength(1);
    });

    it('counts what each had before it, and sends them for their money to whoever has it', async () => {
      const organizer = await createOrganizer(t, 'trust');
      await organizer.owner.request('PUT', '/v1/organizer-profile', { body: WHO });
      const published = await publishedEvent(organizer.api, smallTheatre, { name: 'Moonrise' });
      const show = {
        organizer,
        place: '',
        ...published,
        address: `/v1/store/${organizer.slug}/events/${published.event.id}`,
      };
      const { email, buyer, claim: _claim } = await holderOf(show);
      const holding = async (quantity: number) =>
        (
          await buyer.request('POST', `${show.address}/holds`, {
            body: { generalAdmission: [{ sectionId: floorOf(show), quantity }] },
          })
        ).json<{ id: string }>().id;
      const confirm = async (id: string, paidBy: string) =>
        expect(
          (await organizer.api('POST', `/v1/holds/${id}/confirm`, { paidBy })).statusCode,
        ).toBe(200);
      const [{ id: first }] = (await ownerQuery<{ id: string }>(
        'select id from holds where event_id = $1',
        [published.event.id],
      )) as [{ id: string }];
      await confirm(first, 'free');
      await confirm(await holding(1), 'cash');
      const down = new Error('connect ECONNREFUSED');
      mail.failures.set(email, [down]);
      await moving(show, 7);
      await eventually(async () => mail.failures.get(email)!.length === 0);
      // Chosen for the new date, so it is not what this mail is about
      await confirm(await holding(4), 'free');
      t.clock.advance(60);
      await quiet(organizer.orgId);
      const [told, another] = toldOf(email);
      expect(another).toBeUndefined();
      expect(told!.text).toContain('Your 3 tickets are good for the new date');
      expect(told!.text).toContain('Give 2 tickets back in My tickets by');
      expect(told!.text).toContain(`for 1 ticket more. Ask trust org: ${WHO.email}.`);
    });

    it('is still told when Kataar has stopped the event since, but calls no ticket good', async () => {
      const show = await selling({ name: 'Moonrise' });
      const holder = await holderOf(show);
      await holder.claim();
      mail.failures.set(holder.email, [new Error('connect ECONNREFUSED')]);
      await moving(show, 7);
      await eventually(async () => mail.failures.get(holder.email)!.length === 0);
      await kataar('stop', show.event.id, 'The venue does not know about it.');
      expect((await moving(show, 7)).json()).toMatchObject({
        statusCode: 409,
        code: 'event.stopped',
      });
      t.clock.advance(60);
      await quiet(show.organizer.orgId);
      const [told] = toldOf(holder.email);
      expect(told!.text).toMatch(/It is now: Tuesday,? 22 January 2030/);
      expect(told!.text).toContain('Please do not travel before we write to you');
      expect(told!.text).not.toContain('good for the new date');
      expect(mail.to(holder.email)).toContain('Please read this before you go to Moonrise');
    });

    it('says the date that counts by the time it is sent, and nothing to those who have no ticket left', async () => {
      const show = await selling({ name: 'Moonrise' });
      const [stays, leaves] = [await holderOf(show), await holderOf(show)];
      await stays.claim();
      const { id } = (await leaves.claim()).json<{ id: string }>();
      const down = new Error('connect ECONNREFUSED');
      for (const { email } of [stays, leaves]) {
        mail.failures.set(email, [down]);
      }
      await moving(show, 7);
      await eventually(async () =>
        [stays, leaves].every(({ email }) => mail.failures.get(email)!.length === 0),
      );
      expect(
        (
          await leaves.buyer.request(
            'POST',
            `/v1/store/${show.organizer.slug}/bookings/${id}/return`,
          )
        ).statusCode,
      ).toBe(204);
      await moving(show, 7);
      t.clock.advance(60);
      await quiet(show.organizer.orgId);
      expect(toldOf(leaves.email)).toEqual([]);
      // Two moves, two mails, and both name the day it is on now
      expect(toldOf(stays.email).map(({ text }) => /It is now: \S+ (\d+)/.exec(text)?.[1])).toEqual(
        ['29', '29'],
      );
    });
  });

  describe('stopped sales', () => {
    it('sell to nobody, not even to those who have their places already', async () => {
      const show = await selling();
      const early = await holderOf(show);
      expect((await early.claim()).statusCode).toBe(201);
      const late = await holderOf(show);
      await kataar('stop', show.event.id, 'It may not be real.');

      expect((await late.claim()).json()).toMatchObject({ code: 'hold.event_stopped' });
      const next = await late.buyer.request('POST', `${show.address}/holds`, {
        body: { generalAdmission: [{ sectionId: floorOf(show), quantity: 1 }] },
      });
      expect(next.json()).toMatchObject({ code: 'hold.event_not_on_sale' });
      expect(await get<EventDetails>(show.address)).toMatchObject({
        status: 'closed',
        stopped: true,
      });
      expect(JSON.stringify(await get<EventDetails>(show.address))).not.toContain('not be real');
      forget();
      expect(await found(show.place)).toEqual([]);
    });

    it('keep their organizer from selling a copy instead, until it is settled', async () => {
      const { organizer, event, venue } = await selling();
      const another = await publishedEvent(organizer.api);
      await organizer.api('POST', `/v1/events/${another.event.id}/close`);
      await kataar('stop', event.id, 'It may not be real.');
      const body = {
        venueId: venue.id,
        name: 'Opening Night 2',
        startsAt: '2030-01-15T14:30:00.000Z',
        ticketTypes: [
          {
            name: 'Floor',
            priceMinor: 100,
            currency: 'INR',
            sectionIds: venue.sections.map(({ id }) => id),
          },
        ],
      };
      const draft = (await organizer.api('POST', '/v1/events', body)).json<{ id: string }>();
      for (const way of [`${draft.id}/publish`, `${another.event.id}/reopen`]) {
        expect((await organizer.api('POST', `/v1/events/${way}`)).json()).toMatchObject({
          statusCode: 409,
          code: 'event.other_stopped',
        });
      }
      // Not a yes that means nothing: Kataar would open them again
      expect((await organizer.api('POST', `/v1/events/${event.id}/close`)).json()).toMatchObject({
        code: 'event.stopped',
      });
      await kataar('open', event.id);
      expect((await organizer.api('POST', `/v1/events/${draft.id}/publish`)).statusCode).toBe(200);
    });

    it('are opened again by Kataar alone, as they were before', async () => {
      const { organizer, event, address } = await selling();
      const shut = await selling();
      await shut.organizer.api('POST', `/v1/events/${shut.event.id}/close`);
      await kataar('stop', event.id, 'We are checking it.');
      await kataar('stop', shut.event.id, 'We are checking it.');
      expect((await organizer.api('POST', `/v1/events/${event.id}/reopen`)).json()).toMatchObject({
        code: 'event.stopped',
      });
      expect(await read(organizer, event)).toMatchObject({
        status: 'closed',
        stoppedBecause: 'We are checking it.',
      });
      // Another reason does not make it forget what was before
      await kataar('stop', event.id, 'The artist does not know about it.');

      await kataar('open', event.id);
      await kataar('open', shut.event.id);
      expect(await get<EventDetails>(address)).toMatchObject({ status: 'on_sale', stopped: false });
      expect(await read(shut.organizer, shut.event)).toMatchObject({
        status: 'closed',
        stoppedBecause: null,
      });
      const activity = (await organizer.owner.request('GET', '/v1/audit-events')).json<
        Json<AuditLog>
      >();
      expect(activity.data.map(({ action }) => action)).toEqual(
        expect.arrayContaining(['event.sales_stopped', 'event.stop_lifted']),
      );
    });

    it('are told to everybody with a ticket, once, and so is their end', async () => {
      const show = await selling({ name: 'Moonrise' });
      const holder = await holderOf(show, 3);
      expect((await holder.claim()).statusCode).toBe(201);
      // Two orders, and still one mail
      const more = (
        await holder.buyer.request('POST', `${show.address}/holds`, {
          body: { generalAdmission: [{ sectionId: floorOf(show), quantity: 1 }] },
        })
      ).json<{ id: string }>();
      expect(
        (
          await holder.buyer.request(
            'POST',
            `/v1/store/${show.organizer.slug}/holds/${more.id}/claim`,
          )
        ).statusCode,
      ).toBe(201);
      const without = await holderOf(show);

      await kataar('stop', show.event.id, 'It may not be real.');
      const told = await mailed(holder.email, 'Please read this before you go to Moonrise');
      expect(told).toMatchObject({
        replyTo: HELP,
        text: expect.stringContaining('Your 4 tickets stay in My tickets'),
      });
      // Free tickets: there is no money to speak of
      expect(told.text).not.toContain('paid');
      expect(told.text).not.toContain('not be real');
      expect(
        (await mailed(await emailOf(show.organizer), 'We have stopped the sales of Moonrise')).text,
      ).toContain('It may not be real.');
      await kataar('stop', show.event.id, 'The venue does not know about it.');
      await quiet(show.organizer.orgId);
      expect(mail.sent.filter(({ to }) => to === holder.email)).toHaveLength(1);

      await kataar('open', show.event.id);
      await mailed(holder.email, 'Moonrise goes ahead');
      await mailed(await emailOf(show.organizer), 'Moonrise is on sale again');
      await quiet(show.organizer.orgId);
      expect(mail.sent.filter(({ to }) => to === without.email)).toEqual([]);
    });

    it('name all that was paid, booking fee included, and a failed try to pay counts for nothing', async () => {
      const show = await selling({ name: 'Paid Moonrise' });
      const holder = await holderOf(show, 2);
      expect((await holder.claim()).statusCode).toBe(201);
      // As if they had cost ₹1,000 together: how a payment gets here is tested with the checkout
      await ownerQuery('update bookings set total_minor = 100000 where event_id = $1', [
        show.event.id,
      ]);
      const pay = (status: string, booking: string) =>
        ownerQuery(
          `insert into checkouts (org_id, hold_id, provider, status, amount_minor, currency, fee_bps, booking_id) select org_id, hold_id, 'razorpay', $2, 103540, currency, 200, ${booking} from bookings where event_id = $1`,
          [show.event.id, status],
        );
      await pay('failed', 'null');
      await pay('completed', 'id');

      await kataar('stop', show.event.id, 'It may not be real.');
      const told = await mailed(holder.email, 'Please read this before you go to Paid Moonrise');
      expect(told.text).toContain('The ₹1,035.40 you paid is not paid out');
    });

    it('and what was paid for the batch that sold then, when the event moves after that batch has sold out', async () => {
      const show = await selling(
        { name: 'Early Moonrise' },
        { price: 99_900, batches: [{ name: 'Early bird', priceMinor: 50_000, quantity: 2 }] },
      );
      const { email, buyer, id } = await holderOf(show, 2);
      const { totalMinor, bookingFeeMinor } = (
        await buyer.request('GET', `/v1/store/${show.organizer.slug}/holds/${id}`)
      ).json<{ totalMinor: number; bookingFeeMinor: number }>();
      expect((await show.organizer.api('POST', `/v1/holds/${id}/confirm`)).statusCode).toBe(200);
      // As if they had paid it through Kataar, like above
      await ownerQuery(
        `insert into checkouts (org_id, hold_id, provider, status, amount_minor, currency, fee_bps, booking_id) select org_id, hold_id, 'razorpay', 'completed', $2, currency, 200, id from bookings where event_id = $1`,
        [show.event.id, totalMinor + bookingFeeMinor],
      );
      const startsAt = '2030-02-15T14:30:00.000Z';
      expect(
        (
          await show.organizer.owner.request('PUT', `/v1/events/${show.event.id}/date`, {
            body: { startsAt },
          })
        ).statusCode,
      ).toBe(200);
      expect((await mailed(email, /Early Moonrise/)).text).toContain(
        'you get all of your ₹1,035.40 back',
      );
    });

    it('are told to the organizer also when they are those of the other dates, and the one that was named is cancelled', async () => {
      const nextWeek = '2030-01-22T14:30:00.000Z';
      const { organizer, event } = await selling({
        name: 'Weekly Laughs',
        moreDates: [{ startsAt: nextWeek }],
      });
      const { shows } = (await organizer.api('GET', `/v1/events/${event.id}/dates`)).json<
        Json<ShowList>
      >();
      const other = shows.find(({ id }) => id !== event.id)!;
      await organizer.api('POST', `/v1/events/${other.id}/publish`);
      expect(
        (await organizer.owner.request('POST', `/v1/events/${event.id}/cancel`)).statusCode,
      ).toBe(202);
      const owner = await emailOf(organizer);

      for (let said = 0; said < 2; said++) {
        await kataar('stop', event.id, 'It may not be real.');
      }
      expect(await read(organizer, { ...event, id: other.id })).toMatchObject({
        status: 'closed',
        stoppedBecause: 'It may not be real.',
      });
      await mailed(owner, 'We have stopped the sales of Weekly Laughs');
      await kataar('open', event.id);
      await mailed(owner, 'Weekly Laughs is on sale again');
      await quiet(organizer.orgId);
      expect(mail.to(owner).filter((subject) => subject.includes('Weekly Laughs'))).toEqual([
        'We have stopped the sales of Weekly Laughs',
        'Weekly Laughs is on sale again',
      ]);
    });
  });

  describe('a type and a poster', () => {
    it('are put right by Kataar, and the organizer hears of it', async () => {
      const { organizer, event } = await selling({ name: 'Ridge Walk', type: 'stand-up' });
      await kataar('move', event.id, 'treks');
      await kataar('take-poster', event.id);
      expect(await read(organizer, event)).toMatchObject({
        type: 'treks',
        category: 'outdoors',
        poster: null,
      });
      await mailed(await emailOf(organizer), /^We moved Ridge Walk to /);
    });

    it('and so is the picture next to a name, on every date of the series, whichever date was named', async () => {
      const dates = ['2030-01-22T14:30:00.000Z', '2030-01-29T14:30:00.000Z'];
      const { organizer, event } = await selling({
        name: 'Weekly Ragas',
        performers: [{ name: 'Meera' }],
        moreDates: dates.map((startsAt) => ({ startsAt })),
      });
      const [file] = await ownerQuery<{ id: string }>(
        "insert into media_files (org_id, status, width, height, created_at) values ($1, 'ready', 800, 1000, now()) returning id",
        [organizer.orgId],
      );
      const ids = (
        await ownerQuery<{ id: string }>(
          'select id from events where series_id = $1 order by starts_at',
          [event.id],
        )
      ).map(({ id }) => id);
      for (const id of ids.slice(1)) {
        expect((await organizer.api('POST', `/v1/events/${id}/publish`)).statusCode).toBe(200);
      }
      await ownerQuery(
        'update event_people set picture_id = $1, picture_width = 800, picture_height = 1000 where event_id = any($2)',
        [file!.id, ids],
      );
      const left = () =>
        ownerQuery('select event_id from event_people where picture_id = $1', [file!.id]);
      expect([ids.length, (await left()).length]).toEqual([3, 3]);

      expect(await kataar('take-picture', ids[1]!, 'Meera')).toContain(
        'No event of theirs shows that picture any more',
      );
      expect(await left()).toEqual([]);
      expect(await ownerQuery('select status from media_files where id = $1', [file!.id])).toEqual([
        { status: 'removed' },
      ]);
    });

    it('are not touched on a draft, which nobody sees', async () => {
      const organizer = await createOrganizer(t, 'drafting');
      const venue = (await organizer.api('POST', '/v1/venues', standingClub(10))).json<
        PublishedEvent['venue']
      >();
      const draft = await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'Not Yet',
        startsAt: '2030-01-15T14:30:00.000Z',
        ticketTypes: [
          { name: 'Floor', priceMinor: 100, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
        ],
      });
      await expect(
        kataar('stop', draft.json<{ id: string }>().id, 'Whatever.'),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('a series', () => {
    const DAY = 24 * 60 * 60;
    /** A night each day from in an hour on, and a pass that sells until the last one is over. All of it free. */
    const nights = async (count: number) => {
      const organizer = await createOrganizer(t, 'nights');
      await organizer.owner.request('PUT', '/v1/organizer-profile', { body: WHO });
      await kataar('approve', organizer.slug);
      const place = city();
      const venue = (
        await organizer.api('POST', '/v1/venues', { ...standingClub(100), city: place })
      ).json<PublishedEvent['venue']>();
      const section = venue.sections[0]!.id;
      const at = (night: number, hours: number) =>
        new Date(t.clock.now().getTime() + (night * DAY + hours * 3600) * 1000).toISOString();
      const like = (places: number) => ({
        venueId: venue.id,
        ticketTypes: [{ name: 'Floor', priceMinor: FREE, currency: 'INR', sectionIds: [section] }],
        sectionLimits: [{ sectionId: section, places }],
      });
      const make = async (path: string, body: object = {}) => {
        const answer = await organizer.api('POST', `/v1/events${path}`, body);
        expect(answer.statusCode).toBeLessThan(300);
        return answer.json<{ id: string }>();
      };
      const moreDates = Array.from({ length: count - 1 }, (_, i) => ({
        startsAt: at(i + 1, 1),
        endsAt: at(i + 1, 4),
      }));
      const { id } = await make('', {
        ...like(80),
        name: 'Garba Nights',
        startsAt: at(0, 1),
        endsAt: at(0, 4),
        moreDates,
      });
      const pass = await make('', {
        ...like(20),
        name: 'Every Night',
        passFor: id,
        startsAt: at(0, 1),
        endsAt: at(count - 1, 4),
        salesEndAt: at(count - 1, 4),
      });
      await make(`/${id}/publish?dates=coming`);
      await make(`/${pass.id}/publish`);
      const dates = (
        await ownerQuery<{ id: string }>(
          'select id from events where series_id = $1 and not is_pass order by starts_at',
          [id],
        )
      ).map((date) => date.id);
      const states = async () =>
        (
          await ownerQuery<{ status: string; stopped_because: string | null }>(
            'select status, stopped_because from events where id = any($1) order by is_pass, starts_at',
            [[...dates, pass.id]],
          )
        ).map((event) => (event.stopped_because === null ? event.status : 'stopped'));
      return { organizer, place, venue, dates, pass: pass.id, at, make, states, section };
    };

    it('loses one night, and everybody with a pass is told once, but nobody beside the letter about their money', async () => {
      const { organizer, venue, dates, pass, at, section } = await nights(3);
      const second = dates[1]!;
      const show = (id: string) => ({ venue, address: `/v1/store/${organizer.slug}/events/${id}` });
      const [withPass, onlyThatNight, both] = [
        await holderOf(show(pass)),
        await holderOf(show(second)),
        await holderOf(show(pass), 1),
      ];
      for (const { claim } of [withPass, onlyThatNight, both]) {
        expect((await claim()).statusCode).toBe(201);
      }
      const own = (
        await both.buyer.request('POST', `${show(second).address}/holds`, {
          body: { generalAdmission: [{ sectionId: section, quantity: 1 }] },
        })
      ).json<{ id: string }>();
      expect(
        (await both.buyer.request('POST', `/v1/store/${organizer.slug}/holds/${own.id}/claim`))
          .statusCode,
      ).toBe(201);

      const cancel = () => organizer.owner.request('POST', `/v1/events/${second}/cancel`);
      expect((await Promise.all([cancel(), cancel()])).map(({ statusCode }) => statusCode)).toEqual(
        [202, 202],
      );
      await quiet(organizer.orgId);
      const night = new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'long',
        timeZone: 'Asia/Kolkata',
      }).format(new Date(at(1, 1)));
      const told = ({ email }: { email: string }) =>
        mail.sent.filter(
          ({ to, subject }) => to === email && subject === `Garba Nights on ${night} is cancelled`,
        );
      // Those with a ticket for that night get the letter of their order, from the events of bookings, which `worker.test.ts` proves
      expect([withPass, onlyThatNight, both].map((one) => told(one).length)).toEqual([1, 0, 0]);
      expect(told(withPass)[0]!.text).toContain('Your pass is good for all the other dates');
    });

    it('is stopped with its pass, which goes on selling after the first night, and not where it is over', async () => {
      const { organizer, dates, pass, states, section } = await nights(4);
      t.clock.advance(DAY + 2 * 3600); // the second night is on
      await kataar('stop', dates[2]!, 'It may not be real.');
      expect(await states()).toEqual(['on_sale', 'stopped', 'stopped', 'stopped', 'stopped']);
      const buyer = await signInWithCode(t, uniqueEmail('late'));
      const hold = await buyer.request('POST', `/v1/store/${organizer.slug}/events/${pass}/holds`, {
        body: { generalAdmission: [{ sectionId: section, quantity: 1 }] },
      });
      expect(hold.json()).toMatchObject({ code: 'hold.event_not_on_sale' });
    });

    it('is opened again with the dates that have passed since, and then sells more dates', async () => {
      const { dates, states, at, make } = await nights(4);
      await kataar('stop', dates[1]!, 'We are checking it.');
      t.clock.advance(2 * DAY + 6 * 3600);
      await kataar('open', dates[1]!);
      expect(await states()).toEqual(['on_sale', 'on_sale', 'on_sale', 'on_sale', 'on_sale']);
      const more = await make(`/${dates[0]}/dates`, { dates: [{ startsAt: at(9, 0) }] });
      const [added] = (more as unknown as { added: { id: string }[] }).added;
      await make(`/${added!.id}/publish`);
    });

    it('does not come back to Explore with a date that is copied from one of the past', async () => {
      const { dates, place, at, make } = await nights(3);
      t.clock.advance(6 * 3600); // the first night is over
      forget();
      expect(await found(place)).toEqual([dates[1]]);
      await kataar('off-explore', dates[1]!, 'The venue does not know about it.');
      const { added } = (await make(`/${dates[0]}/dates`, {
        dates: [{ startsAt: at(9, 0) }],
      })) as unknown as { added: { id: string }[] };
      await make(`/${added[0]!.id}/publish`);
      forget();
      expect(await found(place)).toEqual([]);
      await kataar('on-explore', dates[2]!);
      forget();
      expect(await found(place)).toEqual([dates[1]]);
    });
  });

  describe('a report', () => {
    const send = (address: string, body: object, from = '10.1.1.1') =>
      t.http.inject({
        method: 'POST',
        url: `${address}/reports`,
        payload: body,
        remoteAddress: from,
      });

    it('comes from anybody, reaches Kataar, and is answered', async () => {
      const { address, event, organizer } = await selling({ name: 'Ghost Concert' });
      const reporter = uniqueEmail('reporter');
      const sent = await send(address, {
        reason: 'not_real',
        details: ' The hall is closed that day. ',
        email: reporter,
      });
      expect([sent.statusCode, sent.body]).toEqual([204, '']);
      const ours = await eventually(async () =>
        mail.sent.find(
          (message) => message.to === HELP && message.subject === 'Report: Ghost Concert',
        )!,
      );
      expect(ours).toMatchObject({
        replyTo: reporter,
        text: expect.stringContaining('The hall is closed that day.'),
      });
      const { id } = (
        await ownerQuery<{ id: string }>('select id from event_reports where event_id = $1', [
          event.id,
        ])
      )[0]!;
      expect(await kataar('list')).toContain(id);

      await kataar('answer', id, 'off_explore');
      await kataar('answer', id, 'nothing_found');
      const answer = await mailed(reporter, 'Your report about Ghost Concert');
      expect(answer.text).toContain('off Explore');
      await quiet(organizer.orgId);
      expect(mail.sent.filter(({ to }) => to === reporter)).toHaveLength(1);
      expect(await kataar('list')).not.toContain(id);
    });

    it('names each video that the event shows, with the way to take it down, and none that nobody sees', async () => {
      const { address, event, organizer } = await selling({
        name: 'Filmed Night',
        performers: [{ name: 'Asha' }, { name: 'Ravi' }],
      });
      const addVideo = async () =>
        (
          await ownerQuery<{ id: string }>(
            "insert into media_files (org_id, kind, status, published_as, width, height, seconds, created_at) values ($1, 'video', 'ready', gen_random_uuid(), 640, 360, 5, now()) returning id",
            [organizer.orgId],
          )
        )[0]!.id;
      const greet = async (performer: string, shownAt: Date | null) =>
        (
          await ownerQuery<{ id: string }>(
            'insert into event_greetings (org_id, event_id, person_id, token_hash, link_expires_at, file_id, shown_at, created_at) select $1, $2, id, gen_random_uuid()::text, now(), $4, $5, now() from event_people where event_id = $2 and name = $3 returning id',
            [organizer.orgId, event.id, performer, await addVideo(), shownAt],
          )
        )[0]!.id;
      await ownerQuery('update events set video_id = $1 where id = $2', [
        await addVideo(),
        event.id,
      ]);
      const [shown, hidden] = [await greet('Asha', t.clock.now()), await greet('Ravi', null)];
      await send(address, { reason: 'my_work' });
      const { text } = await mailed(HELP, 'Report: Filmed Night');
      expect(text).toContain(`pnpm operator take-video ${event.id}`);
      expect(text).toContain(
        `It shows a greeting from Asha:\npnpm operator take-greeting ${event.id} ${shown}`,
      );
      expect(text).not.toContain(hidden);
    });

    it('is never shown to the organizer', async () => {
      const { address, event, organizer } = await selling();
      const reporter = uniqueEmail('afraid');
      await send(address, { reason: 'my_work', email: reporter });
      await quiet(organizer.orgId);
      const answers = await Promise.all(
        [
          '/v1/audit-events',
          `/v1/events/${event.id}`,
          `/v1/events/${event.id}/sales`,
          '/v1/events',
        ].map(async (url) => (await organizer.owner.request('GET', url)).body),
      );
      expect(answers.join()).not.toContain(reporter);
      expect(mail.sent.filter(({ to, text }) => to !== HELP && text.includes(reporter))).toEqual(
        [],
      );
    });

    it('fills no mailbox, however many come', async () => {
      const { address, organizer, event } = await selling({ name: 'Much Discussed' });
      const about = () => mail.sent.filter(titled('Report: Much Discussed'));
      const together = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          send(address, { reason: 'wrong_details' }, `10.2.0.${i}`),
        ),
      );
      expect(together.map(({ statusCode }) => statusCode)).toEqual(Array(8).fill(204));
      await quiet(organizer.orgId);
      expect(about()).toHaveLength(5);
      expect(
        await ownerQuery('select 1 from event_reports where event_id = $1', [event.id]),
      ).toHaveLength(8);
      // Whoever says something small many times does not hide what somebody else says
      await send(address, { reason: 'not_real' }, '10.2.1.1');
      await quiet(organizer.orgId);
      expect(about()).toHaveLength(6);
      t.clock.advance(60 * 60);
      await send(address, { reason: 'wrong_details' }, '10.2.1.2');
      await quiet(organizer.orgId);
      expect(about()).toHaveLength(7);
    });

    it.each([
      ['no reason', {}],
      ['a reason of its own', { reason: 'boring' }],
      ['an address that is none', { reason: 'not_real', email: 'me' }],
      ['a whole book', { reason: 'not_real', details: 'x'.repeat(2_001) }],
      ['more than was asked', { reason: 'not_real', answer: 'corrected' }],
    ])('is refused with %s', async (_what, body) => {
      const { address } = await selling({ approved: false });
      expect((await send(address, body)).statusCode).toBe(400);
    });

    it('comes five times an hour from one address at most', async () => {
      const { address } = await selling({ approved: false });
      for (let i = 0; i < 5; i++) {
        expect((await send(address, { reason: 'not_real' }, '10.9.9.9')).statusCode).toBe(204);
      }
      const sixth = await send(address, { reason: 'not_real' }, '10.9.9.9');
      expect(sixth.statusCode).toBe(429);
      expect(sixth.json()).toMatchObject({
        code: 'rate_limited',
        message: expect.stringContaining(HELP),
      });
      // An hour, and not the minute that is counted everywhere else
      expect(await t.app.get<Redis>(VALKEY).ttl('ratelimit:report:10.9.9.9')).toBeGreaterThan(3500);
      expect((await send(address, { reason: 'not_real' }, '10.9.9.8')).statusCode).toBe(204);
    });

    it('is about an event that everybody can see', async () => {
      const { address, organizer } = await selling({ approved: false });
      const other = await selling({ approved: false });
      expect(
        (await send(address.replace(organizer.slug, other.organizer.slug), { reason: 'not_real' }))
          .statusCode,
      ).toBe(404);
    });
  });
});
