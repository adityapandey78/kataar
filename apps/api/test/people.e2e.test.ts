import { Client as Database } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it, onTestFinished, vi } from 'vitest';
import type {
  AuditLog,
  Discovery,
  EventDetails,
  EventPeople,
  EventSetup,
  Json,
  ShowSales,
  Suggestions,
} from '@kataar/shared';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { eventFor, smallTheatre, type VenueResponse } from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

type Setup = Json<EventSetup>;
type Entry = {
  id?: string | null;
  name: string;
  role?: string | null;
  pictureId?: string | null;
  link?: string | null;
};
interface Lists {
  performers: Entry[];
  sponsors: Entry[];
}

/** Addresses of pictures are made of this. Nothing here fetches one. */
const STORAGE = {
  MEDIA_STORAGE_URL: 'http://127.0.0.1:1',
  MEDIA_STORAGE_KEY_ID: 'k',
  MEDIA_STORAGE_SECRET: 's',
  MEDIA_UPLOADS_BUCKET: 'uploads',
  MEDIA_PUBLIC_BUCKET: 'media',
  MEDIA_PUBLIC_URL: 'http://127.0.0.1:1/media',
};
/** Other test files share the database, so names and this city are used nowhere else. */
const CITY = 'Udupi';

describe('who is on stage and who pays for it (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  let stranger: Organizer;
  let venue: VenueResponse;
  let anyone: Client;

  const saturday = (week: number, time = '19:30') =>
    new Date(Date.parse(`2030-01-05T${time}:00+05:30`) + week * 7 * 86_400_000).toISOString();
  const create = async (more: Record<string, unknown> = {}, by = organizer, at = venue) => {
    const made = await by.api(
      'POST',
      '/v1/events',
      eventFor(at, { startsAt: saturday(0), ...more }),
    );
    expect([made.statusCode, made.json<{ message?: string }>().message]).toEqual([201, undefined]);
    return made.json<Setup>();
  };
  const read = async (id: string) => (await organizer.api('GET', `/v1/events/${id}`)).json<Setup>();
  const put = async (id: string, body: object, { by = organizer, dates = '' } = {}) => {
    const answer = await by.api('PUT', `/v1/events/${id}/people${dates}`, body);
    return {
      http: answer.statusCode,
      code: answer.json<{ code?: string }>().code,
      body: answer.json<Setup>(),
    };
  };
  const save = async (id: string, lists: Partial<Lists>, dates = '') => {
    const { http, body } = await put(id, { performers: [], sponsors: [], ...lists }, { dates });
    expect(http).toBe(200);
    return body;
  };
  const publish = async (id: string, by = organizer) =>
    expect((await by.api('POST', `/v1/events/${id}/publish?dates=coming`)).statusCode).toBe(200);
  const seen = async (id: string) =>
    anyone.request('GET', `/v1/store/${organizer.slug}/events/${id}`);
  const datesOf = async (seriesId: string) =>
    Promise.all(
      (
        await ownerQuery<{ id: string }>(
          'select id from events where series_id = $1 order by starts_at',
          [seriesId],
        )
      ).map(({ id }) => read(id)),
    );
  /** A picture that has arrived and was checked. */
  const picture = async (by = organizer, status = 'ready') =>
    (
      await ownerQuery<{ id: string }>(
        'insert into media_files (org_id, status, width, height, created_at) values ($1, $2, 600, 800, now()) returning id',
        [by.orgId, status],
      )
    )[0]!.id;
  /** What was written down about an event, the newest first. */
  const activityOf = async (id: string) =>
    (await organizer.owner.request('GET', '/v1/audit-events?limit=20'))
      .json<Json<AuditLog>>()
      .data.filter(({ action, target }) => action === 'event.people_changed' && target?.id === id)
      .map(({ metadata }) => metadata);
  /** Kataar takes a picture down as `ModerationService` does it, and stands still before the end until `meanwhile` waits for it. */
  const takenDownDuring = async <T>(pictureId: string, meanwhile: () => Promise<T>): Promise<T> => {
    const taking = new Database({ connectionString: inject('ownerDatabaseUrl') });
    await taking.connect();
    try {
      await taking.query('begin');
      await taking.query('select 1 from media_files where id = $1 for update', [pictureId]);
      await taking.query("update media_files set status = 'removed' where id = $1", [pictureId]);
      await taking.query(
        'update event_people set picture_id = null, picture_width = null, picture_height = null where picture_id = $1',
        [pictureId],
      );
      const answer = meanwhile();
      await vi.waitFor(async () => {
        const { rows } = await taking.query(
          'select 1 from pg_stat_activity where application_name = $1 and pg_backend_pid() = any(pg_blocking_pids(pid))',
          [t.connectionName],
        );
        expect(rows).not.toHaveLength(0);
      }, 5_000);
      await taking.query('commit');
      return await answer;
    } finally {
      await taking.end();
    }
  };
  const queued = async (id: string) =>
    (await ownerQuery('select 1 from media_queue where file_id = $1', [id])).length === 1;
  const namesOf = ({ performers }: Json<EventPeople>) => performers.map(({ name }) => name);
  const idsOf = ({ performers }: Json<EventPeople>) => performers.map(({ id }) => id);
  /** As a form sends back what it was given. */
  const again = ({ performers, sponsors }: Json<EventPeople>): Lists => {
    const entry = ({ picture: shown, ...one }: Json<EventPeople>['performers'][number]) => ({
      ...one,
      pictureId: shown?.id ?? null,
    });
    return { performers: performers.map(entry), sponsors: sponsors.map(entry) };
  };

  beforeAll(async () => {
    t = await createTestApp([], STORAGE);
    anyone = new Client(t.http);
    organizer = await createOrganizer(t, 'people');
    stranger = await createOrganizer(t, 'people-stranger');
    await approve(organizer, stranger);
    venue = (
      await organizer.api('POST', '/v1/venues', { ...smallTheatre, city: CITY })
    ).json<VenueResponse>();
  });
  afterAll(() => t.app.close());

  describe('are named', () => {
    it('with the event, in the order of the bill, and everybody reads them once it is public', async () => {
      const pictureId = await picture();
      const event = await create({
        performers: [{ name: ' Arjun Rao ', role: 'Sitar', pictureId }, { name: 'The Tin Roofs' }],
        sponsors: [
          { name: 'Chai Point & Sons', role: 'Tea partner', link: 'https://chai.example' },
        ],
      });
      expect(event.performers).toEqual([
        {
          id: expect.any(String),
          name: 'Arjun Rao',
          role: 'Sitar',
          picture: expect.objectContaining({ id: pictureId, width: 600, height: 800 }),
        },
        { id: expect.any(String), name: 'The Tin Roofs', role: null, picture: null },
      ]);
      expect(event.sponsors).toEqual([
        {
          id: expect.any(String),
          name: 'Chai Point & Sons',
          role: 'Tea partner',
          picture: null,
          link: 'https://chai.example',
        },
      ]);

      expect((await seen(event.id)).statusCode).toBe(404);
      await publish(event.id);
      const { performers, sponsors } = event;
      expect((await seen(event.id)).json<Json<EventDetails>>()).toMatchObject({
        performers,
        sponsors,
      });
      expect(
        (await organizer.api('GET', `/v1/events/${event.id}/sales`)).json<Json<ShowSales>>(),
      ).toMatchObject({ performers, sponsors });
    });

    it('by nobody: then there are two empty lists', async () => {
      expect(await create()).toMatchObject({ performers: [], sponsors: [] });
    });

    it('and stay when a draft is changed by somebody who does not speak of them', async () => {
      const event = await create({
        performers: [{ name: 'Meera' }],
        sponsors: [{ name: 'Chai Point & Sons' }],
      });
      const change = async (more: Record<string, unknown>) =>
        (
          await organizer.api(
            'PUT',
            `/v1/events/${event.id}`,
            eventFor(venue, { startsAt: saturday(0), ...more }),
          )
        ).json<Setup>();
      expect(await change({ name: 'Second Night' })).toMatchObject({
        performers: event.performers,
        sponsors: event.sponsors,
      });
      expect(await change({ performers: [] })).toMatchObject({
        performers: [],
        sponsors: event.sponsors,
      });
    });

    it('which makes another version of the event, so that two people do not overwrite each other', async () => {
      const event = await create();
      const { version } = await save(event.id, { performers: [{ name: 'Meera' }] });
      expect(version).not.toBe(event.version);
      const late = await organizer.api(
        'PUT',
        `/v1/events/${event.id}`,
        eventFor(venue, { startsAt: saturday(0), performers: [], version: event.version }),
      );
      expect([late.statusCode, namesOf(await read(event.id))]).toEqual([409, ['Meera']]);
    });
  });

  describe('are changed', () => {
    it('while the event sells, and the activity says what they were', async () => {
      const event = await create({ performers: [{ name: 'Meera' }] });
      await publish(event.id);
      const changed = await save(event.id, {
        performers: [{ name: 'Tara' }],
        sponsors: [{ name: 'Chai Point & Sons' }],
      });
      expect([changed.status, namesOf(changed)]).toEqual(['on_sale', ['Tara']]);
      const { data } = (await organizer.owner.request('GET', '/v1/audit-events?limit=1')).json<
        Json<AuditLog>
      >();
      expect(data[0]).toMatchObject({
        action: 'event.people_changed',
        target: { id: event.id },
        metadata: {
          performers: [{ name: 'Tara' }],
          performersBefore: [{ name: 'Meera' }],
          sponsors: [{ name: 'Chai Point & Sons' }],
          sponsorsBefore: [],
        },
      });
    });

    it('also when only a link or a picture is another one: the activity keeps both', async () => {
      const [first, second] = [await picture(), await picture()];
      const shop = { name: 'Chai Point & Sons' };
      const event = await create({
        performers: [{ name: 'Meera', pictureId: first }],
        sponsors: [{ ...shop, link: 'https://chai.example' }],
      });
      await save(event.id, {
        performers: [{ name: 'Meera' }],
        sponsors: [{ ...shop, link: 'https://tea.example' }],
      });
      await save(event.id, {
        performers: [{ name: 'Meera', pictureId: second }],
        sponsors: [{ ...shop, link: 'https://tea.example' }],
      });
      const meera = (pictureId: string) => [{ name: 'Meera', link: null, pictureId }];
      const sponsor = (link: string) => [{ ...shop, link, pictureId: null }];
      expect(await activityOf(event.id)).toEqual([
        {
          performers: meera(second),
          performersBefore: meera(first),
          sponsors: sponsor('https://tea.example'),
          sponsorsBefore: sponsor('https://tea.example'),
        },
        {
          performers: meera(first),
          performersBefore: meera(first),
          sponsors: sponsor('https://tea.example'),
          sponsorsBefore: sponsor('https://chai.example'),
        },
      ]);
    });

    it('by the first of two people, and the second is told when they send the version they saw', async () => {
      const { id, version } = await create({ performers: [{ name: 'Meera' }] });
      const lists = (name: string) => ({ performers: [{ name }], sponsors: [], version });
      expect((await put(id, lists('Tara'))).http).toBe(200);
      expect(await put(id, lists('Arjun Rao'))).toMatchObject({ http: 409, code: 'event.changed' });
      expect(namesOf(await read(id))).toEqual(['Tara']);
    });

    it('and keep their ids, in another order, under another name, and when nobody sends the ids', async () => {
      const event = await save((await create()).id, {
        performers: [{ name: 'Arjun Rao', role: 'Sitar' }, { name: 'Meera' }, { name: 'Tara' }],
        sponsors: [{ name: 'Meera' }],
      });
      const [arjun, meera, tara] = idsOf(event);
      const sent = again(event);
      const turned = await save(event.id, {
        ...sent,
        performers: [
          { ...sent.performers[2]! },
          { ...sent.performers[0]!, name: 'Arjun Rao Trio' },
        ],
      });
      expect(turned.performers.map(({ id, name, role }) => [id, name, role])).toEqual([
        [tara, 'Tara', null],
        [arjun, 'Arjun Rao Trio', 'Sitar'],
      ]);
      expect(turned.sponsors).toEqual(event.sponsors);
      expect(
        idsOf(
          await save(event.id, { performers: [{ name: 'ARJUN RAO TRIO' }, { name: 'Meera' }] }),
        ),
      ).toEqual([arjun, expect.not.stringMatching(meera!)]);
    });

    it('twice with the same result, also at the same moment', async () => {
      const { id } = await create();
      const lists = { performers: [{ name: 'Meera' }, { name: 'Tara' }], sponsors: [] };
      const both = await Promise.all([put(id, lists), put(id, lists)]);
      expect(both.map(({ http }) => http)).toEqual([200, 200]);
      expect(idsOf(both[0]!.body)).toEqual(idsOf(both[1]!.body));
      expect(namesOf(await read(id))).toEqual(['Meera', 'Tara']);
    });

    it('without touching what others keep with an entry', async () => {
      const event = await save((await create()).id, {
        performers: [{ name: 'Meera' }, { name: 'Tara' }],
      });
      // What refers to a row goes when the row does, so a row must never be deleted and written again
      // In a schema of its own: other test files look at every table in `public`
      await ownerQuery('create schema kept_with_people');
      onTestFinished(async () => void (await ownerQuery('drop schema kept_with_people cascade')));
      await ownerQuery(
        'create table kept_with_people.entry (event_id uuid, id uuid, foreign key (event_id, id) references event_people (event_id, id) on delete cascade)',
      );
      await ownerQuery(
        'insert into kept_with_people.entry select event_id, id from event_people where event_id = $1',
        [event.id],
      );
      await save(event.id, { performers: [{ name: 'Meera', role: 'Sitar' }] });
      expect(
        await ownerQuery('select id from kept_with_people.entry where event_id = $1', [event.id]),
      ).toEqual([{ id: idsOf(event)[0] }]);
    });

    it('only by who may change events, and never for somebody else', async () => {
      const { id } = await create();
      expect((await put(id, { performers: [], sponsors: [] }, { by: stranger })).http).toBe(404);
      const guard = await inviteMember(t, organizer);
      expect(
        (
          await guard.request('PUT', `/v1/events/${id}/people`, {
            body: { performers: [], sponsors: [] },
          })
        ).statusCode,
      ).toBe(403);
      expect(
        (
          await anyone.request('PUT', `/v1/events/${id}/people`, {
            body: { performers: [], sponsors: [] },
          })
        ).statusCode,
      ).toBe(401);
    });

    it('never to somebody of another event: an id from elsewhere counts for nothing', async () => {
      const theirs = await create({ performers: [{ name: 'Meera' }] });
      const mine = await save((await create()).id, {
        performers: [{ id: theirs.performers[0]!.id, name: 'Tara' }],
      });
      expect(idsOf(mine)).not.toEqual(idsOf(theirs));
      expect(namesOf(await read(theirs.id))).toEqual(['Meera']);
    });
  });

  it('are refused when they cannot be', async () => {
    const { id } = await create();
    const performer = { performers: [{ name: 'Meera' }], sponsors: [] };
    const sponsor = (more: object) => ({
      performers: [],
      sponsors: [{ name: 'Chai Point & Sons', ...more }],
    });
    const notWhole = [{}, { performers: [] }];
    const wrong = [
      { performers: [{ name: ' ' }], sponsors: [] },
      { performers: [{ name: 'x'.repeat(81) }], sponsors: [] },
      { performers: [{ name: 'Meera', role: 'x'.repeat(81) }], sponsors: [] },
      { performers: [{ name: 'Meera', link: 'https://meera.example' }], sponsors: [] },
      { performers: [{ name: 'Meera', id: 'no-id' }], sponsors: [] },
      { performers: Array.from({ length: 31 }, (_, i) => ({ name: `Singer ${i}` })), sponsors: [] },
      { performers: [], sponsors: Array.from({ length: 13 }, (_, i) => ({ name: `Shop ${i}` })) },
      sponsor({ link: 'http://chai.example' }),
      sponsor({ link: 'javascript:alert(1)' }),
      sponsor({ link: 'chai.example' }),
      sponsor({ link: 'https://me:secret@chai.example' }),
      sponsor({ link: `https://chai.example/${'x'.repeat(300)}` }),
    ];
    const answers = [];
    for (const lists of [...notWhole, ...wrong]) {
      answers.push([lists, (await put(id, lists)).http]);
    }
    expect(answers).toEqual([...notWhole, ...wrong].map((lists) => [lists, 400]));
    const make = (lists: object) =>
      organizer.api('POST', '/v1/events', eventFor(venue, { startsAt: saturday(0), ...lists }));
    const made = [];
    for (const lists of wrong) {
      made.push([lists, (await make(lists)).statusCode]);
    }
    expect(made).toEqual(wrong.map((lists) => [lists, 400]));

    const twice = { performers: [{ name: 'Meera' }, { name: 'MEERA' }], sponsors: [] };
    expect(await put(id, twice)).toMatchObject({ http: 422, code: 'event.name_twice' });
    const late = await make(twice);
    expect([late.statusCode, late.json<{ code: string }>().code]).toEqual([
      422,
      'event.name_twice',
    ]);
    expect((await put(id, performer)).http).toBe(200);
    expect(namesOf(await read(id))).toEqual(['Meera']);
  });

  describe('have pictures', () => {
    it('of their own organization only, and only those that were checked', async () => {
      const { id } = await create();
      const withPicture = async (pictureId: string) =>
        put(id, { performers: [{ name: 'Meera', pictureId }], sponsors: [] });
      expect((await withPicture(await picture(stranger))).http).toBe(404);
      expect((await withPicture(await picture(organizer, 'removed'))).http).toBe(404);
      expect(await withPicture(await picture(organizer, 'checking'))).toMatchObject({
        http: 422,
        code: 'media.not_ready',
      });
      const created = await organizer.api(
        'POST',
        '/v1/events',
        eventFor(venue, {
          sponsors: [{ name: 'Chai Point & Sons', pictureId: await picture(stranger) }],
        }),
      );
      expect(created.statusCode).toBe(404);
      expect(await read(id)).toMatchObject({ performers: [] });
    });

    it('which stay when nobody speaks of them, and go when somebody takes them away', async () => {
      const pictureId = await picture();
      const event = await save((await create()).id, { performers: [{ name: 'Meera', pictureId }] });
      expect(
        (await save(event.id, { performers: [{ name: 'Meera', role: 'Sitar' }] })).performers[0],
      ).toMatchObject({ role: 'Sitar', picture: { id: pictureId } });
      expect(await queued(pictureId)).toBe(false);
      expect(
        (await save(event.id, { performers: [{ name: 'Meera', pictureId: null }] })).performers[0],
      ).toMatchObject({ picture: null });
      // The worker finds out whether anything else shows it
      expect(await queued(pictureId)).toBe(true);
    });

    it('and Kataar can take one down: it leaves everybody of this organizer, and every poster', async () => {
      const [bad, good] = [await picture(), await picture()];
      const event = await create({
        posterId: bad,
        performers: [
          { name: 'Meera', pictureId: bad },
          { name: 'Tara', pictureId: good },
        ],
      });
      const other = await create({ sponsors: [{ name: 'Chai Point & Sons', pictureId: bad }] });
      await publish(event.id);
      const rulings = t.app.get(ModerationService);
      await expect(rulings.takeDownPersonPicture(event.id, 'Nobody')).rejects.toThrow(
        `Nobody of this name has a picture on this event. These have one: Meera (${event.performers[0]!.id}), Tara (${event.performers[1]!.id})`,
      );
      await rulings.takeDownPersonPicture(event.id, 'meera');
      const after = await read(event.id);
      expect([after.poster, after.performers.map((one) => one.picture?.id)]).toEqual([
        null,
        [undefined, good],
      ]);
      expect((await read(other.id)).sponsors[0]!.picture).toBeNull();
      expect(
        (await put(event.id, { performers: [{ name: 'Meera', pictureId: bad }], sponsors: [] }))
          .http,
      ).toBe(404);
      const { data } = (await organizer.owner.request('GET', '/v1/audit-events?limit=3')).json<
        Json<AuditLog>
      >();
      expect(data.map(({ action, target }) => `${action} ${target?.id}`).toSorted()).toEqual(
        [
          `event.people_changed ${event.id}`,
          `event.people_changed ${other.id}`,
          `event.poster_changed ${event.id}`,
        ].toSorted(),
      );

      // The other way round: a poster that is taken down is no performer's picture either
      await organizer.api('PUT', `/v1/events/${event.id}/poster`, { pictureId: good });
      await rulings.takeDownPoster(event.id);
      expect((await read(event.id)).performers.map((one) => one.picture)).toEqual([null, null]);
      await expect(rulings.takeDownPersonPicture(event.id, 'Tara')).rejects.toThrow(
        'Nobody on this event has a picture',
      );
    });

    it('and a name that only looks like another keeps none of them, and neither does one that nobody can type', async () => {
      const [spaced, hidden, plain] = [await picture(), await picture(), await picture()];
      const event = await create({
        performers: [
          { name: 'Arjun  Rao', pictureId: spaced },
          { name: 'Arj\u200Bun Rao', pictureId: hidden },
        ],
        sponsors: [{ name: '\u0410rjun Rao', pictureId: plain }],
      });
      await publish(event.id);
      const rulings = t.app.get(ModerationService);
      const shown = async () => {
        const { performers, sponsors } = await read(event.id);
        return [...performers, ...sponsors].map((one) => one.picture?.id ?? null);
      };
      await rulings.takeDownPersonPicture(event.id, 'arjun rao');
      // The sponsor begins with a letter of another script
      expect(await shown()).toEqual([null, null, plain]);
      await rulings.takeDownPersonPicture(event.id, event.sponsors[0]!.id);
      expect(await shown()).toEqual([null, null, null]);
    });

    it('and a save that does not speak of a picture does not bring back one that is taken down at that moment', async () => {
      const pictureId = await picture();
      const { id } = await create({ performers: [{ name: 'Meera', pictureId }] });
      const saved = await takenDownDuring(pictureId, () =>
        save(id, { performers: [{ name: 'Meera', role: 'Sitar' }] }),
      );
      expect(saved.performers).toEqual([
        { id: expect.any(String), name: 'Meera', role: 'Sitar', picture: null },
      ]);
    });

    it('and neither do new dates that are added at that moment', async () => {
      const pictureId = await picture();
      const first = await create({ performers: [{ name: 'Meera', pictureId }] });
      const added = await takenDownDuring(pictureId, () =>
        organizer.api('POST', `/v1/events/${first.id}/dates`, {
          dates: [{ startsAt: saturday(1) }],
        }),
      );
      expect(added.statusCode).toBe(201);
      const dates = await datesOf(first.id);
      expect(dates.map(({ performers }) => performers)).toEqual(
        Array.from({ length: 2 }, () => [{ ...first.performers[0], picture: null }]),
      );
    });
  });

  describe('of a series', () => {
    const more = (weeks: number, from = 1) =>
      Array.from({ length: weeks }, (_, i) => ({ startsAt: saturday(from + i) }));

    it('are the same on every date, pictures and ids too, also on one that is added later', async () => {
      const pictureId = await picture();
      const first = await create({
        performers: [{ name: 'Meera', role: 'Sitar', pictureId }, { name: 'Tara' }],
        sponsors: [
          { name: 'Chai Point & Sons', role: 'Tea partner', link: 'https://chai.example' },
        ],
        moreDates: more(2),
      });
      await organizer.api('POST', `/v1/events/${first.id}/dates`, { dates: more(1, 3) });
      const dates = await datesOf(first.id);
      expect(dates).toHaveLength(4);
      for (const { performers, sponsors } of dates) {
        expect({ performers, sponsors }).toEqual({
          performers: first.performers,
          sponsors: first.sponsors,
        });
      }
      expect(
        await ownerQuery('select distinct performer_names from events where series_id = $1', [
          first.id,
        ]),
      ).toEqual([{ performer_names: ['Meera', 'Tara'] }]);
    });

    it('are changed on one date alone, or on all that are to come, where everybody keeps the id of that date', async () => {
      const first = await create({ performers: [{ name: 'Meera' }], moreDates: more(2) });
      const [, second, third] = await datesOf(first.id);
      const alone = await save(second!.id, { performers: [{ name: 'Tara' }] });
      expect((await datesOf(first.id)).map(namesOf)).toEqual([['Meera'], ['Tara'], ['Meera']]);

      const changed = await save(
        first.id,
        { performers: [...again(first).performers, { name: 'Tara', role: 'Dance' }] },
        '?dates=coming',
      );
      const dates = await datesOf(first.id);
      expect(dates.map(namesOf)).toEqual(Array.from({ length: 3 }, () => ['Meera', 'Tara']));
      expect(dates.map(({ performers }) => performers[1]!.role)).toEqual([
        'Dance',
        'Dance',
        'Dance',
      ]);
      const [meera, tara] = idsOf(changed);
      expect(dates.map(idsOf)).toEqual([
        [meera, tara],
        [meera, idsOf(alone)[0]],
        [meera, tara],
      ]);
      expect(meera).toBe(idsOf(third!)[0]);
      const names = async (id: string) =>
        (await activityOf(id)).map((entry) =>
          Object.fromEntries(
            Object.entries(entry).map(([key, people]) => [
              key,
              (people as { name: string }[]).map(({ name }) => name),
            ]),
          ),
        );
      const entry = (performersBefore: string[]) => ({
        performers: ['Meera', 'Tara'],
        performersBefore,
        sponsors: [],
        sponsorsBefore: [],
      });
      expect(await names(first.id)).toEqual([entry(['Meera'])]);
      expect(await names(second!.id)).toEqual([
        entry(['Tara']),
        { ...entry(['Meera']), performers: ['Tara'] },
      ]);
      expect(await names(third!.id)).toEqual([entry(['Meera'])]);
    });

    it('go along when a draft is changed with the other drafts of its series', async () => {
      const first = await create({ performers: [{ name: 'Meera' }], moreDates: more(1) });
      const changed = await organizer.api(
        'PUT',
        `/v1/events/${first.id}?dates=coming`,
        eventFor(venue, { startsAt: saturday(0), performers: [{ name: 'Tara' }] }),
      );
      expect(changed.statusCode).toBe(200);
      expect((await datesOf(first.id)).map(namesOf)).toEqual([['Tara'], ['Tara']]);
    });

    it('and do not go along to a date that is on sale already', async () => {
      const first = await create({ performers: [{ name: 'Meera' }], moreDates: more(2) });
      const [, second] = await datesOf(first.id);
      expect((await organizer.api('POST', `/v1/events/${second!.id}/publish`)).statusCode).toBe(
        200,
      );
      const changed = await organizer.api(
        'PUT',
        `/v1/events/${first.id}?dates=coming`,
        eventFor(venue, { startsAt: saturday(0), performers: [{ name: 'Tara' }] }),
      );
      expect(changed.statusCode).toBe(200);
      expect((await datesOf(first.id)).map(namesOf)).toEqual([['Tara'], ['Meera'], ['Tara']]);
    });
  });

  it('send nobody to a sponsor while Kataar has stopped the sales of the event', async () => {
    const event = await create({
      sponsors: [{ name: 'Chai Point & Sons', role: 'Tea partner', link: 'https://chai.example' }],
    });
    await publish(event.id);
    const rulings = t.app.get(ModerationService);
    const linkOf = async () =>
      (await seen(event.id))
        .json<Json<EventDetails>>()
        .sponsors.map(({ name, link }) => [name, link]);
    // While one event is stopped, nothing else of this organizer goes on sale
    onTestFinished(() => rulings.liftStop(event.id));
    await rulings.stopSales(event.id, 'We look at it.');
    expect(await linkOf()).toEqual([['Chai Point & Sons', null]]);
    expect((await seen(event.id)).body).not.toContain('chai.example');
    await rulings.liftStop(event.id);
    expect(await linkOf()).toEqual([['Chai Point & Sons', 'https://chai.example']]);
  });

  describe('are found on Explore', () => {
    const find = async (q: string) =>
      (await anyone.request('GET', `/v1/discover?${new URLSearchParams({ q })}`))
        .json<Json<Discovery>>()
        .events.map(({ id }) => id);
    const suggest = async (q: string) =>
      (await anyone.request('GET', `/v1/discover/suggestions?${new URLSearchParams({ q })}`)).json<
        Json<Suggestions>
      >().performers;

    it('by one word of their name or several, with the city, in any case, and by no sponsor', async () => {
      const event = await create({
        name: 'An Evening of Strings',
        performers: [{ name: 'Zubin Quillfeather' }, { name: "Beyoncé D'Souza" }],
        sponsors: [{ name: 'Zanyshop' }],
      });
      await publish(event.id);
      const found = [
        'quillfeather',
        'QUILLF',
        'zubin quillfeather',
        'quillfeather zubin',
        'quillfeather udupi',
        'quillfeather strings',
        'quillfeather beyoncé',
        "d'souza quillfeather",
        'dsouza strings',
      ];
      const not = ['zanyshop', 'feather', 'quillfeather nowhereville', 'quillfeather garba'];
      const answers = await Promise.all([...found, ...not].map(async (q) => [q, await find(q)]));
      expect(answers).toEqual([...found.map((q) => [q, [event.id]]), ...not.map((q) => [q, []])]);
    });

    it('while somebody types, each once however many events they are in, the busiest first', async () => {
      const series = await create({
        name: 'Weekly',
        performers: [{ name: 'Ottoline Vex' }],
        moreDates: [{ startsAt: saturday(1) }],
      });
      const single = await create({
        name: 'One Night',
        performers: [{ name: 'ottoline vex' }, { name: 'Ottoline Aardvark' }],
      });
      for (const { id } of [series, single]) {
        await publish(id);
      }
      expect(await suggest('ottoline')).toEqual([
        { name: expect.stringMatching(/^ottoline vex$/i), events: 2 },
        { name: 'Ottoline Aardvark', events: 1 },
      ]);
      expect(await suggest('vex ott')).toHaveLength(1);
      expect(await suggest('vex udupi')).toEqual([
        { name: expect.stringMatching(/^ottoline vex$/i), events: 2 },
      ]);
      expect(await suggest('')).toEqual([]);
    });

    it('as one, when two organizers name the same, and never more than three', async () => {
      const theirs = (
        await stranger.api('POST', '/v1/venues', { ...smallTheatre, city: CITY })
      ).json<VenueResponse>();
      const shared = { performers: [{ name: 'Peregrine Moss' }] };
      const [ours, others] = [
        await create({ name: 'Here', ...shared }),
        await create({ name: 'There', ...shared }, stranger, theirs),
      ];
      await publish(ours.id);
      await publish(others.id, stranger);
      expect(await suggest('peregrine')).toEqual([{ name: 'Peregrine Moss', events: 2 }]);
      expect((await find('peregrine')).toSorted()).toEqual([ours.id, others.id].toSorted());

      const four = await create({
        name: 'Everybody',
        performers: ['Ash', 'Birch', 'Cedar'].map((name) => ({ name: `Peregrine ${name}` })),
      });
      await publish(four.id);
      // Another word, because the answer to the first one is kept for a while
      const suggested = await suggest('peregrin');
      expect([suggested.length, suggested[0]]).toEqual([3, { name: 'Peregrine Moss', events: 2 }]);
    });

    it('never before the event is public, and never once it is off Explore, closed or stopped', async () => {
      const rulings = t.app.get(ModerationService);
      let word = 0;
      const leaks = async (state: (id: string, name: string) => Promise<unknown>) => {
        const name = `Hushname${'abcdefgh'[word++]}`;
        const event = await create({ performers: [{ name }] });
        await state(event.id, name);
        const answers = await Promise.all(
          ['/v1/discover?q=', '/v1/discover/suggestions?q='].map(
            async (path) => (await anyone.request('GET', path + name)).body,
          ),
        );
        const all = await Promise.all(
          ['/v1/discover', '/v1/discover/shelves?city=Udupi', `/v1/store/${organizer.slug}`].map(
            async (path) => (await anyone.request('GET', path)).body,
          ),
        );
        return [
          (await find(name)).length,
          (await suggest(name)).length,
          [...answers, ...all].some((body) => body.includes(name)),
        ];
      };
      expect(await leaks(async () => {})).toEqual([0, 0, false]);
      expect(await leaks((id) => publish(id))).toEqual([1, 1, true]);
      const off = [
        async (id: string) =>
          organizer.api('PUT', `/v1/events/${id}/explore`, { onExplore: false }),
        async (id: string) => rulings.takeOffExplore(id, 'We look at it.'),
        async (id: string) => organizer.api('POST', `/v1/events/${id}/close`),
      ];
      for (const take of off) {
        expect(
          await leaks(async (id) => {
            await publish(id);
            await take(id);
          }),
        ).toEqual([0, 0, false]);
      }
      const stopped = await leaks(async (id) => {
        await publish(id);
        await rulings.stopSales(id, 'We look at it.');
      });
      expect(stopped).toEqual([0, 0, false]);
    });
  });
});
