import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditLog, EventSetup, Json, SeriesDates, ShowList } from '@kataar/shared';
import { eventFor, publishedEvent, smallTheatre, type VenueResponse } from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

type Setup = Json<EventSetup>;

describe('deleting a draft (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  let theatre: VenueResponse;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'drafts');
    theatre = (await organizer.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
  });
  afterAll(() => t.app.close());

  const saturday = (week: number) =>
    new Date(Date.parse('2030-01-05T19:30:00+05:30') + week * 7 * 86_400_000).toISOString();
  const draft = async (more: object = {}) =>
    (
      await organizer.api(
        'POST',
        '/v1/events',
        eventFor(theatre, { startsAt: saturday(0), ...more }),
      )
    ).json<Setup>();
  /** The status, and with a refusal its code. */
  const send = async (
    method: 'POST' | 'DELETE',
    path: string,
    body?: object,
    by: Pick<Organizer, 'api'> = organizer,
  ) => {
    const answer = await by.api(method, `/v1/events${path}`, body);
    return answer.statusCode < 400
      ? answer.statusCode
      : (answer.json<{ code?: string }>().code ?? answer.statusCode);
  };
  const remove = (id: string, by?: Pick<Organizer, 'api'>) =>
    send('DELETE', `/${id}`, undefined, by);
  const read = async (id: string) => (await organizer.api('GET', `/v1/events/${id}`)).statusCode;
  const datesOf = (seriesId: string) =>
    ownerQuery<{ id: string; status: string }>(
      'select id, status from events where series_id = $1 and not is_pass order by starts_at',
      [seriesId],
    );
  const deletions = (id: string) =>
    ownerQuery<{ metadata: { name: string } }>(
      "select metadata from audit_events where target_id = $1 and action = 'event.deleted'",
      [id],
    );

  it('takes it off every list with its prices, lets its pictures go, and leaves its name in the activity', async () => {
    const picture = async () =>
      (
        await ownerQuery<{ id: string }>(
          "insert into media_files (org_id, status, width, height, created_at) values ($1, 'ready', 800, 1000, now()) returning id",
          [organizer.orgId],
        )
      )[0]!.id;
    const [poster, face] = [await picture(), await picture()];
    const { id } = await draft({
      name: 'A First Try',
      posterId: poster,
      performers: [{ name: 'Asha Rao', pictureId: face }],
    });
    expect(await remove(id)).toBe(204);
    expect(await read(id)).toBe(404);
    expect(
      (await organizer.api('GET', '/v1/events?when=draft&limit=100'))
        .json<Json<ShowList>>()
        .shows.map((show) => show.id),
    ).not.toContain(id);
    expect(await ownerQuery('select 1 from ticket_types where event_id = $1', [id])).toEqual([]);
    expect(await ownerQuery('select 1 from event_people where event_id = $1', [id])).toEqual([]);
    expect(
      await ownerQuery('select 1 from media_queue where file_id = any($1)', [[poster, face]]),
    ).toHaveLength(2);
    const activity = (await organizer.owner.request('GET', '/v1/audit-events')).json<
      Json<AuditLog>
    >();
    expect(activity.data.find(({ action }) => action === 'event.deleted')).toMatchObject({
      metadata: { name: 'A First Try' },
    });
    expect(await remove(id)).toBe(404);
    expect(await deletions(id)).toHaveLength(1);
  });

  it('takes its batches along, and leaves those of others', async () => {
    const floor = {
      name: 'Floor',
      priceMinor: 99_900,
      currency: 'INR',
      sectionIds: theatre.sections.map(({ id }) => id),
      batches: [
        { name: 'Early bird', priceMinor: 50_000, quantity: 10 },
        { name: 'Regular', priceMinor: 99_900 },
      ],
    };
    const [gone, stays] = [
      await draft({ ticketTypes: [floor] }),
      await draft({ ticketTypes: [floor], startsAt: saturday(1) }),
    ];
    const batchesOf = async ({ id }: Setup) =>
      (
        await ownerQuery<{ name: string }>(
          'select name from ticket_batches where event_id = $1 order by position',
          [id],
        )
      ).map(({ name }) => name);
    expect(await batchesOf(gone)).toEqual(['Early bird', 'Regular']);
    expect(await remove(gone.id)).toBe(204);
    expect(await batchesOf(gone)).toEqual([]);
    expect(await batchesOf(stays)).toEqual(['Early bird', 'Regular']);
  });

  it('lets its video go too', async () => {
    const [video] = await ownerQuery<{ id: string }>(
      "insert into media_files (org_id, kind, status, width, height, seconds, published_as, created_at) values ($1, 'video', 'ready', 1280, 720, 20, gen_random_uuid(), now()) returning id",
      [organizer.orgId],
    );
    const { id } = await draft();
    await ownerQuery('update events set video_id = $2 where id = $1', [id, video!.id]);
    expect(await remove(id)).toBe(204);
    expect(
      await ownerQuery('select 1 from video_queue where file_id = $1', [video!.id]),
    ).toHaveLength(1);
  });

  it('is for drafts alone: whatever has been on sale stays', async () => {
    const { event } = await publishedEvent(organizer.api);
    expect(await remove(event.id)).toBe('event.was_on_sale');
    await send('POST', `/${event.id}/close`);
    expect(await remove(event.id)).toBe('event.was_on_sale');
    expect(
      (await organizer.owner.request('POST', `/v1/events/${event.id}/cancel`)).statusCode,
    ).toBe(202);
    expect(await remove(event.id)).toBe('event.was_on_sale');
    expect(await read(event.id)).toBe(200);
  });

  it('is for those who may write events, in their own organization', async () => {
    const { id } = await draft();
    expect(await remove(id, await createOrganizer(t, 'drafts-stranger'))).toBe(404);
    expect((await t.http.inject({ method: 'DELETE', url: `/v1/events/${id}` })).statusCode).toBe(
      401,
    );
    for (const role of ['finance', 'support', 'gate_staff'] as const) {
      const member = await inviteMember(t, organizer, role);
      expect([role, (await member.request('DELETE', `/v1/events/${id}`)).statusCode]).toEqual([
        role,
        403,
      ]);
    }
    const manager = await inviteMember(t, organizer, 'event_manager');
    expect((await manager.request('DELETE', `/v1/events/${id}`)).statusCode).toBe(204);
  });

  it('either deletes a draft or puts it on sale, when two people ask at once', async () => {
    const outcomes = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const { id } = await draft();
        const answers = await Promise.all([remove(id), send('POST', `/${id}/publish`), remove(id)]);
        return { answers, left: await read(id) };
      }),
    );
    for (const { answers, left } of outcomes) {
      const [one, published, two] = answers;
      const deleted = published === 404;
      expect({ published, removed: [one, two].toSorted(), left }).toEqual(
        deleted
          ? { published: 404, removed: [204, 404], left: 404 }
          : { published: 200, removed: ['event.was_on_sale', 'event.was_on_sale'], left: 200 },
      );
    }
  });

  describe('of a series', () => {
    const series = async (weeks: number) => {
      const first = await draft({
        moreDates: Array.from({ length: weeks - 1 }, (_, i) => ({ startsAt: saturday(i + 1) })),
      });
      return { first, ids: (await datesOf(first.id)).map(({ id }) => id) };
    };

    it('takes the first date alone, and the others go on under the address that buyers have', async () => {
      const { first, ids } = await series(3);
      expect(await send('POST', `/${ids[1]}/publish`)).toBe(200);
      expect(await remove(first.id)).toBe(204);
      expect((await datesOf(first.id)).map(({ id }) => id)).toEqual(ids.slice(1));

      const shown = (
        await t.http.inject({ url: `/v1/store/${organizer.slug}/series/${first.id}` })
      ).json<Json<SeriesDates>>();
      expect(shown.dates.map(({ id }) => id)).toEqual([ids[1]]);
      // Whatever is done to all dates together still finds them
      expect(await send('POST', `/${ids[2]}/dates`, { dates: [{ startsAt: saturday(3) }] })).toBe(
        201,
      );
      expect(await send('POST', `/${ids[2]}/publish?dates=coming`)).toBe(200);
      expect((await datesOf(first.id)).map(({ status }) => status)).toEqual([
        'on_sale',
        'on_sale',
        'on_sale',
      ]);
      const pass = eventFor(theatre, {
        name: 'All of them',
        startsAt: saturday(1),
        endsAt: saturday(3),
        passFor: ids[1],
      });
      expect((await organizer.api('POST', '/v1/events', pass)).json<Setup>()).toMatchObject({
        seriesId: first.id,
        isPass: true,
      });
    });

    it('goes on counting its dates one after the other when the first is gone', async () => {
      const { first, ids } = await series(3);
      await remove(first.id);
      const add = (id: string) =>
        send('POST', `/${id}/dates`, { dates: [{ startsAt: saturday(9) }] });
      expect((await Promise.all([add(ids[1]!), add(ids[2]!)])).toSorted()).toEqual([
        201,
        'series.same_start',
      ]);
      expect(await datesOf(first.id)).toHaveLength(3);
    });

    it('keeps one date for as long as there is a pass', async () => {
      const { first, ids } = await series(2);
      const pass = (
        await organizer.api(
          'POST',
          '/v1/events',
          eventFor(theatre, {
            name: 'Both',
            startsAt: saturday(0),
            endsAt: saturday(1),
            passFor: first.id,
          }),
        )
      ).json<Setup>();
      const both = await Promise.all(ids.map((id) => remove(id)));
      expect(both.toSorted()).toEqual([204, 'series.pass_needs_a_date']);
      expect(await remove(pass.id)).toBe(204);
      const [last] = await datesOf(first.id);
      expect(await remove(last!.id)).toBe(204);
    });
  });
});
