import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLOCK } from '@/common/clock/clock.js';
import { MailService } from '@/common/mail/mail.service.js';
import { ENV } from '@/config/env.js';
import { PlacesBack } from '@/worker/services/places-back.js';
import { WorkerModule } from '@/worker/worker.module.js';
import { eventually } from '@test/checkout-driver.js';
import { publishedEvent, standingClub } from '@test/fixtures.js';
import { type Client, createOrganizer, createTestApp, FlakyMail, type Organizer, ownerQuery, signInWithCode, type TestApp, testEnv, uniqueEmail } from '@test/support.js';

const MINUTE = 60;
const HALF_AN_HOUR = 30 * MINUTE;
const DAY = 24 * 60 * MINUTE;
const SUBJECT = 'Tickets are back: Opening Night';

interface Waiter {
  email: string;
  client: Client;
}

describe('places that came back', () => {
  let t: TestApp;
  let organizer: Organizer;
  let workers: INestApplicationContext[] = [];
  const mail = new FlakyMail();

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'back');
    const start = () => Test.createTestingModule({ imports: [WorkerModule] }).overrideProvider(ENV).useValue(testEnv()).overrideProvider(CLOCK).useValue(t.clock).overrideProvider(MailService).useValue(mail).compile();
    // Two, since each person hears once also when several look. They look by themselves too, so a test only makes sure that it has happened
    workers = await Promise.all([start(), start()]);
    await Promise.all(workers.map((worker) => worker.init()));
  }, 60_000);

  afterAll(async () => {
    await Promise.all([...workers, t?.app].map((app) => app?.close()));
  });

  const look = () => Promise.all(workers.map((worker) => worker.get(PlacesBack).look()));
  /** Long enough for places to count as back, with a look at its beginning and its end. */
  const watch = async (seconds = 31) => {
    await look();
    t.clock.advance(seconds);
    await look();
    await quiet();
  };
  const quiet = async () => expect(await eventually(() => ownerQuery(`select id from mail_queue where kind = 'waiter.places_back'`), (left) => left.length === 0)).toEqual([]);

  /** Every place is held by the organizer, each on its own. */
  async function soldOut(capacity: number, event: Record<string, unknown> = {}) {
    const { event: made, venue } = await publishedEvent(organizer.api, standingClub(capacity), event, 0);
    const sectionId = venue.sections[0]!.id;
    const hold = async () => {
      const held = await organizer.api('POST', `/v1/events/${made.id}/holds`, { generalAdmission: [{ sectionId, quantity: 1 }] });
      expect(held.statusCode).toBe(201);
      return held.json<{ id: string }>().id;
    };
    const holds: string[] = [];
    for (let i = 0; i < capacity; i++) holds.push(await hold());
    // Nothing here is about a hold that runs out by itself
    await ownerQuery(`update holds set expires_at = expires_at + interval '30 days' where event_id = $1`, [made.id]);
    return {
      id: made.id,
      sectionId,
      release: async (count = 1) => {
        for (const id of holds.splice(0, count)) expect((await organizer.api('DELETE', `/v1/holds/${id}`)).statusCode).toBeLessThan(300);
      },
      holdAgain: async () => {
        holds.push(await hold());
        await ownerQuery(`update holds set expires_at = expires_at + interval '30 days' where id = $1`, [holds.at(-1)]);
      },
      wait: async (count: number): Promise<Waiter[]> => {
        const people: Waiter[] = [];
        for (let i = 0; i < count; i++) {
          const email = uniqueEmail('waiter');
          const client = await signInWithCode(t, email);
          expect((await client.request('PUT', `/v1/account/waits/${made.id}`)).statusCode).toBe(204);
          people.push({ email, client });
        }
        return people;
      },
    };
  }
  /** How often each of them has heard. */
  const heard = (people: Waiter[]) => people.map(({ email }) => mail.to(email).filter((subject) => subject === SUBJECT).length);
  const waitsOf = async ({ client }: Waiter) => (await client.request('GET', '/v1/account/wishes')).json<{ waits: string[] }>().waits;

  it('are told to as many people as there are places, in the order they asked, and the next ones hear when nobody took them', async () => {
    const show = await soldOut(3);
    const people = await show.wait(4);
    await watch();
    expect(heard(people)).toEqual([0, 0, 0, 0]);

    await show.release(2);
    await watch();
    expect(heard(people)).toEqual([1, 1, 0, 0]);
    // The first two have a head start, and more looks change nothing about that
    await watch();
    expect(heard(people)).toEqual([1, 1, 0, 0]);
    await show.holdAgain();
    t.clock.advance(10 * MINUTE);
    await watch();
    expect(heard(people)).toEqual([1, 1, 1, 0]);

    const letter = mail.sent.find(({ to, subject }) => to === people[0]!.email && subject === SUBJECT)!;
    expect(letter.text).toContain(`/${organizer.slug}/events/${show.id}`);
    const [, code] = letter.text.match(/\/tickets\/stop#(\S+)/)!;
    expect((await t.http.inject({ method: 'POST', url: '/v1/account/waits/stop', payload: { code } })).statusCode).toBe(204);
    expect(await waitsOf(people[0]!)).toEqual([]);
    expect(await waitsOf(people[1]!)).toEqual([show.id]);
  });

  it('cause no mail when somebody else holds them again', async () => {
    const show = await soldOut(1);
    const people = await show.wait(2);
    for (let i = 0; i < 3; i++) {
      await show.release();
      await look();
      t.clock.advance(20);
      await show.holdAgain();
      await look();
      t.clock.advance(20);
    }
    await quiet();
    expect(heard(people)).toEqual([0, 0]);
  });

  it('are told to one person once a day at most, and again only after they were gone', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await show.release();
    await watch();
    expect(heard(people)).toEqual([1]);
    // Still free the next day: that is no news
    t.clock.advance(DAY);
    await watch();
    expect(heard(people)).toEqual([1]);

    await show.holdAgain();
    await watch();
    await show.release();
    await watch();
    expect(heard(people)).toEqual([2]);
    // Gone and back within the day
    t.clock.advance(HALF_AN_HOUR);
    await show.holdAgain();
    await watch();
    await show.release();
    await watch();
    expect(heard(people)).toEqual([2]);
  });

  it('are told to nobody who holds or has tickets, and whoever has some does not wait any more', async () => {
    const show = await soldOut(3);
    const people = await show.wait(3);
    await show.release(3);
    const holdFor = async ({ client }: Waiter) => (await client.request('POST', `/v1/store/${organizer.slug}/events/${show.id}/holds`, { body: { generalAdmission: [{ sectionId: show.sectionId, quantity: 1 }] } })).json<{ id: string }>().id;
    const [buys, holds] = people as [Waiter, Waiter, Waiter];
    const claimed = await buys.client.request('POST', `/v1/store/${organizer.slug}/holds/${await holdFor(buys)}/claim`);
    expect(claimed.statusCode).toBeLessThan(300);
    await holdFor(holds);
    await watch();
    expect(heard(people)).toEqual([0, 0, 1]);
    expect(await waitsOf(buys)).toEqual([]);
    expect(await waitsOf(holds)).toEqual([show.id]);
  });

  it('are no news while sales are closed, and once the event is over nobody waits for it', async () => {
    const show = await soldOut(1, { startsAt: new Date(t.clock.now().getTime() + 5 * 60 * MINUTE * 1000).toISOString() });
    const people = await show.wait(1);
    await organizer.api('POST', `/v1/events/${show.id}/close`);
    await show.release();
    await watch();
    expect(heard(people)).toEqual([0]);
    expect(await waitsOf(people[0]!)).toEqual([show.id]);
    t.clock.advance(6 * 60 * MINUTE);
    await look();
    expect(await waitsOf(people[0]!)).toEqual([]);
  });

  it('go to the queue of a waiting room first', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await ownerQuery('update events set waiting_room = true where id = $1', [show.id]);
    await show.release();
    await watch();
    t.clock.advance(5 * MINUTE);
    await watch();
    expect(heard(people)).toEqual([0]);
    t.clock.advance(7 * MINUTE);
    await watch();
    expect(heard(people)).toEqual([1]);
  });

  it('that are gone before the mail is sent are not told, and the person keeps their turn', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    // As the worker leaves it when it has decided whom to tell
    await ownerQuery('update ticket_waits set waits = false, told_at = $2 where event_id = $1', [show.id, t.clock.now()]);
    await ownerQuery(`insert into mail_queue (kind, org_id, event_id, user_id, due_at) select 'waiter.places_back', org_id, event_id, user_id, $2 from ticket_waits where event_id = $1`, [show.id, t.clock.now()]);
    await quiet();
    expect(heard(people)).toEqual([0]);
    await show.release();
    await watch();
    expect(heard(people)).toEqual([1]);
  });
});
