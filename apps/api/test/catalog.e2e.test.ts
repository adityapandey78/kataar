import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import {
  type Json,
  MAX_EVENT_DESCRIPTION,
  MAX_SUGGESTED_TYPE,
  type VenueList,
} from '@kataar/shared';
import {
  eventFor,
  type EventResponse,
  placedTheatre,
  publishedEvent,
  smallTheatre,
  type VenueResponse,
} from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

describe('catalog: venues and events (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'catalog');
  });

  afterAll(() => t.app.close());

  const createVenue = async (by = organizer): Promise<VenueResponse> => {
    const res = await by.api('POST', '/v1/venues', smallTheatre);
    expect(res.statusCode).toBe(201);
    return res.json();
  };

  const inHours = (hours: number) =>
    new Date(t.clock.now().getTime() + hours * 3_600_000).toISOString();
  const opening = async (id: string, body: object) => {
    const res = await organizer.api('PUT', `/v1/events/${id}/opening`, body);
    return { http: res.statusCode, ...res.json<{ code?: string; salesOpenAt: string }>() };
  };
  const onSale = async (change: object = {}) => {
    const event = (
      await organizer.api(
        'POST',
        '/v1/events',
        eventFor(await createVenue(), { description: 'Old words', ...change }),
      )
    ).json<EventResponse>();
    await organizer.api('POST', `/v1/events/${event.id}/publish`);
    return event.id;
  };
  const opensIn = async (hours: number) =>
    onSale({ startsAt: inHours(48), salesOpenAt: inHours(hours) });
  const actionsFor = async (id: string) =>
    (await organizer.owner.request('GET', '/v1/audit-events?limit=100'))
      .json<{ data: { action: string; target: { id: string } | null }[] }>()
      .data.filter((entry) => entry.target?.id === id)
      .map(({ action }) => action);

  describe('venues', () => {
    it('creates a venue with reserved and standing sections and reports their capacity', async () => {
      const venue = await createVenue();

      expect(venue.capacity).toBe(310);
      expect(venue.sections).toEqual([
        expect.objectContaining({ name: 'Stalls', kind: 'reserved', capacity: 10 }),
        expect.objectContaining({ name: 'Floor', kind: 'general_admission', capacity: 300 }),
      ]);
      expect((await organizer.api('GET', `/v1/venues/${venue.id}`)).json()).toEqual(venue);
    });

    it('lists an organization its own venues, newest first, with what each has to sell', async () => {
      const other = await createOrganizer(t, 'venues');
      const older = await createVenue(other);
      const newer = (
        await other.api('POST', '/v1/venues', { ...smallTheatre, name: 'New House', city: 'Pune' })
      ).json<VenueResponse>();

      const { venues } = (await other.api('GET', '/v1/venues')).json<Json<VenueList>>();
      expect(venues.map(({ id }) => id)).toEqual([newer.id, older.id]);
      expect(venues[0]).toEqual({
        id: newer.id,
        name: 'New House',
        city: 'Pune',
        address: null,
        timezone: 'Asia/Kolkata',
        capacity: 310,
        hasMap: false,
        sections: newer.sections.map(({ id, name, kind, capacity }) => ({
          id,
          name,
          kind,
          capacity,
        })),
      });
    });

    it('answers with the rows in the order they were given, front row first', async () => {
      const rows = [
        { label: 'Z', seats: 3 },
        { label: 'AA', seats: 4 },
        { label: 'B', seats: 12 },
      ];
      const { id } = (
        await organizer.api('POST', '/v1/venues', {
          ...smallTheatre,
          sections: [{ name: 'Circle', kind: 'reserved', rows }, smallTheatre.sections[1]],
        })
      ).json<VenueResponse>();
      expect((await organizer.api('GET', `/v1/venues/${id}`)).json()).toMatchObject({
        sections: [
          { name: 'Circle', rows },
          { name: 'Floor', rows: [] },
        ],
      });
    });

    it('keeps a venue map', async () => {
      const res = await organizer.api('POST', '/v1/venues', placedTheatre);
      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({
        stage: placedTheatre.stage,
        sections: placedTheatre.sections.map(({ placement }) => ({ placement })),
      });
      const { venues } = (await organizer.api('GET', '/v1/venues')).json<Json<VenueList>>();
      expect(venues[0]).toMatchObject({ id: res.json<VenueResponse>().id, hasMap: true });
    });

    it('moves sections on the map, also while an event there is on sale, and takes the map away', async () => {
      const { venue, event } = await publishedEvent(organizer.api);
      const [stalls, floor] = venue.sections;
      const [forStalls, forFloor] = placedTheatre.sections.map(({ placement }) => placement);
      const { stage } = placedTheatre;
      const seats = async () =>
        (
          await t.http.inject({
            method: 'GET',
            url: `/v1/store/${organizer.slug}/events/${event.id}/sections/${stalls?.id}/seats`,
          })
        ).json<{ seatIds: string[] }>();
      const before = await seats();
      const change = (body: object, by = organizer) =>
        by.api('PUT', `/v1/venues/${venue.id}/map`, body);
      const map = {
        stage,
        sections: [
          { id: floor?.id, placement: forFloor },
          { id: stalls?.id, placement: forStalls },
        ],
      };

      const changed = await change(map);
      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({
        stage,
        sections: [
          { name: 'Stalls', placement: forStalls },
          { name: 'Floor', placement: forFloor },
        ],
      });
      const seen = await t.http.inject({
        method: 'GET',
        url: `/v1/store/${organizer.slug}/events/${event.id}/seatmap`,
      });
      expect(seen.json()).toMatchObject({
        seatCount: 10,
        stage,
        sections: [{ placement: forStalls }, { placement: forFloor }],
      });
      expect(before.seatIds).toHaveLength(10);
      expect(await seats()).toEqual(before);
      expect(seen.headers['cache-control']).toBe('public, max-age=300');

      const elsewhere = await createVenue();
      for (const [sections, code] of [
        [map.sections.slice(1), 'venue.map_incomplete'],
        [[...map.sections, map.sections[0]], 'venue.unknown_section'],
        [
          [...map.sections, { id: elsewhere.sections[0]?.id, placement: forStalls }],
          'venue.unknown_section',
        ],
        [
          [
            { id: floor?.id, placement: forStalls },
            { id: stalls?.id, placement: forStalls },
          ],
          'venue.invalid_placement',
        ],
      ]) {
        const refused = await change({ stage, sections });
        expect([refused.statusCode, refused.json<{ code: string }>().code]).toEqual([422, code]);
      }
      for (const broken of [
        { stage: [], sections: map.sections },
        { sections: map.sections.map(({ id }) => ({ id, placement: [] })) },
        { sections: map.sections.map(({ id }) => ({ id })) },
      ]) {
        expect((await change(broken)).statusCode).toBe(400);
      }
      expect((await change(map, await createOrganizer(t, 'map-stranger'))).statusCode).toBe(404);
      expect((await organizer.api('GET', `/v1/venues/${venue.id}`)).json()).toEqual(changed.json());

      expect((await change({ sections: [] })).json()).toMatchObject({
        stage: null,
        sections: [{ placement: null }, { placement: null }],
      });
      const log = (await organizer.owner.request('GET', `/v1/audit-events?limit=5`)).json<{
        data: { action: string }[];
      }>();
      expect(log.data.filter(({ action }) => action === 'venue.map_changed')).toHaveLength(2);
    });

    it('refuses a second change of the same map at once, instead of keeping a connection waiting', async () => {
      const venue = await createVenue();
      const other = new Client({ connectionString: inject('ownerDatabaseUrl') });
      await other.connect();
      await other.query('begin');
      await other.query('select 1 from venues where id = $1 for no key update', [venue.id]);
      const refused = await organizer.api('PUT', `/v1/venues/${venue.id}/map`, { sections: [] });
      await other.query('rollback');
      await other.end();
      expect([refused.statusCode, refused.json<{ code: string }>().code]).toEqual([
        409,
        'busy.retry',
      ]);
    });

    it('answers a broken layout rule with 422 and the rule code', async () => {
      const res = await organizer.api('POST', '/v1/venues', {
        ...smallTheatre,
        sections: [
          ...smallTheatre.sections,
          { name: 'floor', kind: 'general_admission', capacity: 5 },
        ],
      });

      expect(res.statusCode).toBe(422);
      expect(res.json()).toMatchObject({ code: 'venue.duplicate_section' });
    });

    it.each([
      ['a missing name', { ...smallTheatre, name: undefined }],
      ['a blank name', { ...smallTheatre, name: '   ' }],
      [
        'a blank section name',
        { ...smallTheatre, sections: [{ name: ' ', kind: 'general_admission', capacity: 5 }] },
      ],
      ['an unknown time zone', { ...smallTheatre, timezone: 'Mars/Olympus' }],
      [
        'an unknown section kind',
        { ...smallTheatre, sections: [{ name: 'Box', kind: 'vip', capacity: 4 }] },
      ],
      [
        'a stage beyond the edge of the map',
        { ...placedTheatre, stage: { ...placedTheatre.stage, x: 1e9 } },
      ],
      ['a list for a stage', { ...placedTheatre, stage: [] }],
      [
        'a list for a placement',
        { ...smallTheatre, sections: [{ ...smallTheatre.sections[0], placement: [] }] },
      ],
      ['an extra field', { ...smallTheatre, ownerId: 'someone-else' }],
    ])('rejects %s with 400', async (_case, body) => {
      expect((await organizer.api('POST', '/v1/venues', body)).statusCode).toBe(400);
    });
  });

  it('refuses text Postgres cannot store with 400, however deep it is', async () => {
    const [section] = smallTheatre.sections;
    const res = await organizer.api('POST', '/v1/venues', {
      ...smallTheatre,
      sections: [{ ...section, name: 'Stalls\0' }],
    });
    expect(res.statusCode).toBe(400);
  });

  describe('events', () => {
    it('takes no pictures without a storage, and everything else works', async () => {
      const picture = await organizer.api('POST', '/v1/pictures', { type: 'image/png', bytes: 1 });
      expect([picture.statusCode, picture.json()]).toEqual([
        503,
        expect.objectContaining({ code: 'media.off' }),
      ]);
      const event = await organizer.api('POST', '/v1/events', eventFor(await createVenue()));
      expect([event.statusCode, event.json()]).toEqual([
        201,
        expect.objectContaining({ poster: null }),
      ]);
    });

    it('keeps the poster of a draft that is saved while the storage is off, and takes it off when somebody says so', async () => {
      const venue = await createVenue();
      const { id } = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      const [file] = await ownerQuery<{ id: string }>(
        "insert into media_files (org_id, status, width, height, created_at) values ($1, 'ready', 800, 1000, now()) returning id",
        [organizer.orgId],
      );
      await ownerQuery(
        'update events set poster_id = $1, poster_width = 800, poster_height = 1000 where id = $2',
        [file!.id, id],
      );
      const poster = async () =>
        (
          await ownerQuery<{ poster_id: string | null }>(
            'select poster_id from events where id = $1',
            [id],
          )
        )[0]?.poster_id;

      // The form saw no poster, and says what it saw
      expect(
        (await organizer.api('PUT', `/v1/events/${id}`, eventFor(venue, { posterId: null })))
          .statusCode,
      ).toBe(200);
      expect(await poster()).toBe(file!.id);
      expect(
        (await organizer.api('PUT', `/v1/events/${id}/poster`, { pictureId: null })).statusCode,
      ).toBe(200);
      expect(await poster()).toBeNull();
      // And the worker deletes it once there is a storage again
      expect(
        await ownerQuery('select 1 from media_queue where file_id = $1', [file!.id]),
      ).toHaveLength(1);
    });

    it('keeps the picture next to a name while the storage is off: the form saw none, and says what it saw', async () => {
      const { id } = (
        await organizer.api(
          'POST',
          '/v1/events',
          eventFor(await createVenue(), { performers: [{ name: 'Meera' }] }),
        )
      ).json<EventResponse>();
      const [file] = await ownerQuery<{ id: string }>(
        "insert into media_files (org_id, status, width, height, created_at) values ($1, 'ready', 800, 1000, now()) returning id",
        [organizer.orgId],
      );
      await ownerQuery(
        'update event_people set picture_id = $1, picture_width = 800, picture_height = 1000 where event_id = $2',
        [file!.id, id],
      );
      const saved = await organizer.api('PUT', `/v1/events/${id}/people`, {
        performers: [{ name: 'Meera', role: 'Sitar', pictureId: null }],
        sponsors: [],
      });
      expect([saved.statusCode, saved.json()]).toEqual([
        200,
        expect.objectContaining({
          performers: [expect.objectContaining({ role: 'Sitar', picture: null })],
        }),
      ]);
      expect(
        await ownerQuery('select picture_id from event_people where event_id = $1', [id]),
      ).toEqual([{ picture_id: file!.id }]);
      expect(await ownerQuery('select 1 from media_queue where file_id = $1', [file!.id])).toEqual(
        [],
      );
    });

    it('keeps the video of a draft too, with what is said in it', async () => {
      const venue = await createVenue();
      const { id } = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      const [file] = await ownerQuery<{ id: string }>(
        "insert into media_files (org_id, kind, status, published_as, width, height, seconds, created_at) values ($1, 'video', 'ready', gen_random_uuid(), 640, 360, 5, now()) returning id",
        [organizer.orgId],
      );
      await ownerQuery(
        "update events set video_id = $1, video_words = 'See you there.' where id = $2",
        [file!.id, id],
      );
      const video = async () =>
        (await ownerQuery('select video_id, video_words from events where id = $1', [id]))[0];

      expect(
        (
          await organizer.api(
            'PUT',
            `/v1/events/${id}`,
            eventFor(venue, { videoId: null, videoWords: null }),
          )
        ).statusCode,
      ).toBe(200);
      expect(await video()).toEqual({ video_id: file!.id, video_words: 'See you there.' });
      expect(
        (await organizer.api('PUT', `/v1/events/${id}/video`, { videoId: null, words: null }))
          .statusCode,
      ).toBe(200);
      expect(await video()).toEqual({ video_id: null, video_words: null });
      expect(
        await ownerQuery('select 1 from video_queue where file_id = $1', [file!.id]),
      ).toHaveLength(1);
    });

    it('creates a draft event that prices every section', async () => {
      const venue = await createVenue();
      const res = await organizer.api('POST', '/v1/events', eventFor(venue));

      expect(res.statusCode).toBe(201);
      const event = res.json<EventResponse>();
      expect(event).toMatchObject({
        status: 'draft',
        holdTtlSeconds: 480,
        maxTicketsPerHold: 10,
        maxTicketsPerPerson: null,
      });
      expect(event.ticketTypes.map((type) => type.name)).toEqual(['Stalls', 'Floor']);
      expect((await organizer.api('GET', `/v1/events/${event.id}`)).json()).toEqual(event);
    });

    it('takes null for what is left open, and a private draft stays private when a change sends null', async () => {
      const venue = await createVenue();
      const { ticketTypes } = eventFor(venue);
      const open = {
        waitingRoom: null,
        onExplore: null,
        endIsGuess: null,
        ticketTypes: ticketTypes.map((type) => ({ ...type, batches: null })),
      };
      const created = await organizer.api('POST', '/v1/events', eventFor(venue, open));
      expect(created.statusCode).toBe(201);
      expect(created.json()).toMatchObject({
        waitingRoom: false,
        onExplore: true,
        endIsGuess: false,
        ticketTypes: [{ batches: [] }, { batches: [] }],
      });

      const { id, version } = (
        await organizer.api('POST', '/v1/events', eventFor(venue, { onExplore: false }))
      ).json<{ id: string; version: number }>();
      const changed = await organizer.api('PUT', `/v1/events/${id}`, {
        ...eventFor(venue, open),
        version,
      });
      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({ waitingRoom: false, onExplore: false });
    });

    it('refuses an event that leaves a section unpriced', async () => {
      const venue = await createVenue();
      const draft = eventFor(venue);
      const res = await organizer.api('POST', '/v1/events', {
        ...draft,
        ticketTypes: draft.ticketTypes.slice(0, 1),
      });

      expect(res.statusCode).toBe(422);
      expect(res.json()).toMatchObject({ code: 'event.section_unassigned' });
    });

    it('refuses a blank event name with 400', async () => {
      const venue = await createVenue();
      expect(
        (await organizer.api('POST', '/v1/events', eventFor(venue, { name: '  ' }))).statusCode,
      ).toBe(400);
    });

    it('refuses an event in the past', async () => {
      const venue = await createVenue();
      const res = await organizer.api(
        'POST',
        '/v1/events',
        eventFor(venue, { startsAt: '2020-01-01T00:00:00.000Z' }),
      );

      expect(res.json()).toMatchObject({ code: 'event.starts_in_past' });
    });

    it('keeps what its organizer calls it when no type fits, and refuses a category that contradicts the type', async () => {
      const venue = await createVenue();
      const created = await organizer.api(
        'POST',
        '/v1/events',
        eventFor(venue, { suggestedType: ' Kite flying ' }),
      );
      expect(created.statusCode).toBe(201);
      const { id } = created.json<EventResponse>();
      expect((await organizer.api('GET', `/v1/events/${id}`)).json()).toMatchObject({
        type: null,
        category: 'other',
        suggestedType: 'Kite flying',
      });

      const refused = await organizer.api(
        'POST',
        '/v1/events',
        eventFor(venue, { type: 'garba', category: 'dance' }),
      );
      expect(refused.statusCode).toBe(422);
      expect(refused.json()).toMatchObject({ code: 'event.wrong_category' });
    });

    it('changes everything about a draft, its venue and prices included', async () => {
      const [venue, elsewhere] = [await createVenue(), await createVenue()];
      const { id } = (
        await organizer.api(
          'POST',
          '/v1/events',
          eventFor(venue, {
            description: 'Old words',
            minAge: 18,
            languages: ['hi'],
            terms: 'Old rules',
            category: 'music',
            maxTicketsPerPerson: 12,
          }),
        )
      ).json<EventResponse>();
      const next = eventFor(elsewhere, {
        name: 'Second Thoughts',
        type: 'plays',
        startsAt: '2031-02-01T10:00:00.000Z',
        maxTicketsPerHold: 4,
      });
      next.ticketTypes[0]!.priceMinor = 1_000;

      const changed = await organizer.api('PUT', `/v1/events/${id}`, next);
      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({
        id,
        venueId: elsewhere.id,
        name: 'Second Thoughts',
        // Not sent, so no longer there
        description: null,
        minAge: null,
        languages: [],
        terms: null,
        maxTicketsPerPerson: null,
        category: 'theatre',
        type: 'plays',
        startsAt: '2031-02-01T10:00:00.000Z',
        status: 'draft',
        maxTicketsPerHold: 4,
        ticketTypes: next.ticketTypes,
      });
      expect((await organizer.api('GET', `/v1/events/${id}`)).json()).toEqual(changed.json());
      expect((await organizer.api('POST', `/v1/events/${id}/publish`)).statusCode).toBe(200);
    });

    it('keeps when an event ends, when its doors open and when its sales end, and takes them away again', async () => {
      const venue = await createVenue();
      const times = {
        startsAt: '2030-01-15T14:30:00.000Z',
        endsAt: '2030-01-17T17:30:00.000Z',
        doorsAt: '2030-01-15T13:30:00.000Z',
        salesEndAt: '2030-01-17T15:30:00.000Z',
      };
      const created = (
        await organizer.api('POST', '/v1/events', eventFor(venue, times))
      ).json<EventResponse>();
      expect(created).toMatchObject(times);
      const changed = await organizer.api('PUT', `/v1/events/${created.id}`, eventFor(venue));
      const none = { endsAt: null, doorsAt: null, salesOpenAt: null, salesEndAt: null };
      expect(changed.json()).toMatchObject(none);
      // The way the API writes them is a way to send them
      expect(
        (await organizer.api('PUT', `/v1/events/${created.id}`, eventFor(venue, none))).json(),
      ).toMatchObject(none);
    });

    it.each([
      ['ends before it starts', { endsAt: '2030-01-15T14:00:00.000Z' }, 'event.ends_before_start'],
      [
        'sells after its start without an end',
        { salesEndAt: '2030-01-15T15:00:00.000Z' },
        'event.sales_end_after_event',
      ],
    ])('refuses an event that %s', async (_case, times, code) => {
      const refused = await organizer.api(
        'POST',
        '/v1/events',
        eventFor(await createVenue(), times),
      );
      expect([refused.statusCode, refused.json<{ code: string }>().code]).toEqual([422, code]);
    });

    it('does not put on sale what nobody could buy any more', async () => {
      const { id } = (
        await organizer.api(
          'POST',
          '/v1/events',
          eventFor(await createVenue(), { startsAt: inHours(3), salesEndAt: inHours(1) }),
        )
      ).json<EventResponse>();
      t.clock.advance(2 * 3600);
      expect((await organizer.api('POST', `/v1/events/${id}/publish`)).json()).toMatchObject({
        code: 'event.sales_end_in_past',
      });
    });

    it('keeps a draft as it was when a change is refused', async () => {
      const venue = await createVenue();
      const event = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      const res = await organizer.api('PUT', `/v1/events/${event.id}`, {
        ...eventFor(venue, { name: 'Half' }),
        ticketTypes: eventFor(venue).ticketTypes.slice(0, 1),
      });

      expect(res.json()).toMatchObject({ code: 'event.section_unassigned' });
      expect((await organizer.api('GET', `/v1/events/${event.id}`)).json()).toEqual(event);
    });

    it('does not change an event on sale: people bought at its date and price', async () => {
      const venue = await createVenue();
      const { id } = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      await organizer.api('POST', `/v1/events/${id}/publish`);

      const res = await organizer.api(
        'PUT',
        `/v1/events/${id}`,
        eventFor(venue, { name: 'Too late' }),
      );
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'event.not_draft' });
    });

    it('publishes once, putting the event on sale', async () => {
      const venue = await createVenue();
      const event = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();

      const published = await organizer.api('POST', `/v1/events/${event.id}/publish`);
      expect(published.statusCode).toBe(200);
      expect(published.json()).toMatchObject({ status: 'on_sale' });

      const again = await organizer.api('POST', `/v1/events/${event.id}/publish`);
      expect(again.statusCode).toBe(409);
      expect(again.json()).toMatchObject({ code: 'event.not_draft' });
    });

    it('refuses to change or publish what someone else has changed in the meantime', async () => {
      const venue = await createVenue();
      const seen = (await organizer.api('POST', '/v1/events', eventFor(venue))).json<
        EventResponse & { version: string }
      >();
      const cheap = eventFor(venue).ticketTypes.map((type) => ({ ...type, priceMinor: 5_000 }));
      const theirs = (
        await organizer.api(
          'PUT',
          `/v1/events/${seen.id}`,
          eventFor(venue, { ticketTypes: cheap, version: seen.version }),
        )
      ).json<typeof seen>();
      expect(theirs.version).not.toBe(seen.version);

      for (const late of [
        await organizer.api('POST', `/v1/events/${seen.id}/publish`, { version: seen.version }),
        await organizer.api(
          'PUT',
          `/v1/events/${seen.id}`,
          eventFor(venue, { version: seen.version }),
        ),
      ]) {
        expect(late.statusCode).toBe(409);
        expect(late.json()).toMatchObject({ code: 'event.changed' });
      }
      expect((await organizer.api('GET', `/v1/events/${seen.id}`)).json()).toEqual(theirs);
      expect(
        (await organizer.api('POST', `/v1/events/${seen.id}/publish`, { version: theirs.version }))
          .statusCode,
      ).toBe(200);
    });

    it('waits for someone who is publishing a draft, and then does not change it', async () => {
      const venue = await createVenue();
      const event = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      const publisher = new Client({ connectionString: inject('ownerDatabaseUrl') });
      await publisher.connect();
      try {
        await publisher.query('begin');
        await publisher.query("update events set status = 'on_sale' where id = $1", [event.id]);
        const change = organizer.api(
          'PUT',
          `/v1/events/${event.id}`,
          eventFor(venue, { name: 'Too late' }),
        );
        // Without the lock, the change would read "draft" here and go on
        await vi.waitFor(async () => {
          const { rows } = await publisher.query(
            'select 1 from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))',
          );
          expect(rows).not.toHaveLength(0); // other files use this database too
        }, 5_000);
        await publisher.query('commit');
        expect((await change).json()).toMatchObject({ code: 'event.not_draft' });
      } finally {
        await publisher.end();
      }
      expect((await organizer.api('GET', `/v1/events/${event.id}`)).json()).toMatchObject({
        name: 'Opening Night',
        ticketTypes: event.ticketTypes,
      });
    });

    it.each(['2027-W05-3', '2027-123', '20270101', '2027-01-01T10', '0000-01-01'])(
      'refuses a start of "%s", which is no moment',
      async (startsAt) => {
        const venue = await createVenue();
        expect(
          (await organizer.api('POST', '/v1/events', eventFor(venue, { startsAt }))).statusCode,
        ).toBe(400);
      },
    );

    it('records venue and event changes in the audit trail', async () => {
      const venue = await createVenue();
      const event = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      await organizer.api('PUT', `/v1/events/${event.id}`, eventFor(venue));
      await organizer.api('POST', `/v1/events/${event.id}/publish`);

      expect(await actionsFor(venue.id)).toEqual(['venue.created']);
      expect((await actionsFor(event.id)).toSorted()).toEqual([
        'event.created',
        'event.published',
        'event.updated',
      ]);
    });
  });

  describe('an event on sale', () => {
    it('closes and reopens its sales, and says so once', async () => {
      const id = await onSale();
      for (const [action, status] of [
        ['close', 'closed'],
        ['close', 'closed'],
        ['reopen', 'on_sale'],
      ] as const) {
        const res = await organizer.api('POST', `/v1/events/${id}/${action}`);
        expect(res.statusCode).toBe(200);
        expect(res.json()).toMatchObject({ id, status });
      }
      expect((await actionsFor(id)).toSorted()).toEqual([
        'event.created',
        'event.published',
        'event.sales_closed',
        'event.sales_reopened',
      ]);
    });

    it('has no sales to close or open before it is published', async () => {
      const draft = (
        await organizer.api('POST', '/v1/events', eventFor(await createVenue()))
      ).json<EventResponse>();
      for (const action of ['close', 'reopen']) {
        const res = await organizer.api('POST', `/v1/events/${draft.id}/${action}`);
        expect(res.statusCode).toBe(409);
        expect(res.json()).toMatchObject({ code: 'event.not_published' });
      }
    });

    it('changes what it is, and its category with it', async () => {
      const id = await onSale();
      const { version: _before, ...before } = (
        await organizer.api('GET', `/v1/events/${id}`)
      ).json<{ version: string }>();
      expect(before).toMatchObject({ type: null, category: 'other' });

      const res = await organizer.api('PUT', `/v1/events/${id}/type`, { type: 'garba' });
      expect(res.statusCode).toBe(200);
      const { version: _after, ...after } = res.json<{ version: string }>();
      expect(after).toEqual({ ...before, type: 'garba', category: 'festival' });
      expect(await actionsFor(id)).toContain('event.type_changed');

      expect(
        (
          await organizer.api('PUT', `/v1/events/${id}/type`, { suggestedType: '  Kite flying ' })
        ).json(),
      ).toMatchObject({ type: null, category: 'other', suggestedType: 'Kite flying' });
      for (const body of [
        {},
        { type: 'opera' },
        { type: null },
        { suggestedType: null },
        { suggestedType: ' ' },
        { suggestedType: 'x'.repeat(MAX_SUGGESTED_TYPE + 1) },
      ]) {
        expect((await organizer.api('PUT', `/v1/events/${id}/type`, body)).statusCode).toBe(400);
      }
      const both = await organizer.api('PUT', `/v1/events/${id}/type`, {
        type: 'garba',
        suggestedType: 'Garba',
      });
      expect(both.statusCode).toBe(422);
      expect(both.json()).toMatchObject({ code: 'event.type_and_suggestion' });
      expect((await organizer.api('GET', `/v1/events/${id}`)).json()).toMatchObject({
        suggestedType: 'Kite flying',
      });
    });

    it('changes its description and nothing else', async () => {
      const id = await onSale();
      const { version: _before, ...before } = (
        await organizer.api('GET', `/v1/events/${id}`)
      ).json<{ version: string }>();

      const res = await organizer.api('PUT', `/v1/events/${id}/description`, {
        description: '  New words  ',
      });
      expect(res.statusCode).toBe(200);
      const { version: _after, ...after } = res.json<{ version: string }>();
      expect(after).toEqual({ ...before, description: 'New words' });
      expect(await actionsFor(id)).toContain('event.description_changed');

      expect(
        (await organizer.api('PUT', `/v1/events/${id}/description`, { description: null })).json(),
      ).toMatchObject({ description: null });
      for (const body of [
        { description: 'x'.repeat(MAX_EVENT_DESCRIPTION + 1) },
        { description: 'Words', name: 'Another show' },
        {},
      ]) {
        expect((await organizer.api('PUT', `/v1/events/${id}/description`, body)).statusCode).toBe(
          400,
        );
      }
    });

    describe('whose sales open later', () => {
      it('can open at another time, with or without a waiting room, as long as they have not opened', async () => {
        const id = await opensIn(2);
        const later = inHours(3);
        expect(await opening(id, { salesOpenAt: later, waitingRoom: true })).toMatchObject({
          http: 200,
          salesOpenAt: later,
          waitingRoom: true,
        });
        expect(await actionsFor(id)).toContain('event.opening_changed');
        expect(await opening(id, { salesOpenAt: later, waitingRoom: false })).toMatchObject({
          http: 200,
          waitingRoom: false,
        });
        t.clock.advance(3 * 3600);
        expect(await opening(id, { salesOpenAt: inHours(1), waitingRoom: false })).toMatchObject({
          http: 409,
          code: 'event.sales_opened',
        });
      });

      it('can open now, which is kept as the time they opened', async () => {
        const id = await opensIn(2);
        const asked = t.clock.now().getTime();
        const { salesOpenAt } = await opening(id, { salesOpenAt: null, waitingRoom: false });
        expect(Date.parse(salesOpenAt)).toBeGreaterThanOrEqual(asked);
        expect(Date.parse(salesOpenAt)).toBeLessThanOrEqual(t.clock.now().getTime());
        expect(await opening(id, { salesOpenAt: null, waitingRoom: false })).toMatchObject({
          http: 409,
          code: 'event.sales_opened',
        });
      });

      it('cannot open in the past, after the start, or without saying when', async () => {
        const id = await opensIn(2);
        expect(await opening(id, { salesOpenAt: inHours(-1), waitingRoom: false })).toMatchObject({
          http: 422,
          code: 'event.sales_open_in_past',
        });
        expect(await opening(id, { salesOpenAt: inHours(48), waitingRoom: false })).toMatchObject({
          http: 422,
          code: 'event.sales_open_after_start',
        });
        const short = await onSale({
          startsAt: inHours(48),
          salesOpenAt: inHours(2),
          salesEndAt: inHours(5),
        });
        expect(await opening(short, { salesOpenAt: inHours(6), waitingRoom: false })).toMatchObject(
          { http: 422, code: 'event.sales_end_before_opening' },
        );
        for (const body of [
          { waitingRoom: true },
          { salesOpenAt: 'tomorrow', waitingRoom: true },
          { salesOpenAt: inHours(3) },
          { salesOpenAt: inHours(3), waitingRoom: true, name: 'x' },
        ]) {
          expect((await opening(id, body)).http).toBe(400);
        }
      });

      it('have no opening to move when they opened with the event, or are still a draft', async () => {
        expect(
          await opening(await onSale(), { salesOpenAt: inHours(1), waitingRoom: true }),
        ).toMatchObject({ http: 409, code: 'event.sales_opened' });
        const draft = (
          await organizer.api(
            'POST',
            '/v1/events',
            eventFor(await createVenue(), { salesOpenAt: inHours(1) }),
          )
        ).json<EventResponse>();
        expect(
          await opening(draft.id, { salesOpenAt: inHours(2), waitingRoom: true }),
        ).toMatchObject({ http: 409, code: 'event.not_published' });
      });
    });

    it('is not for another organization, nor for a member who may not change events', async () => {
      const id = await onSale();
      const [rival, member] = [await createOrganizer(t, 'rival'), await inviteMember(t, organizer)];
      for (const [method, path, body] of [
        ['POST', 'close', {}],
        ['POST', 'reopen', {}],
        ['PUT', 'description', { description: 'Mine' }],
        ['PUT', 'type', { type: 'garba' }],
        ['PUT', 'opening', { salesOpenAt: null, waitingRoom: true }],
        ['PUT', 'rules', { minAge: null, languages: [], terms: null }],
      ] as const) {
        expect((await rival.api(method, `/v1/events/${id}/${path}`, body)).statusCode).toBe(404);
        expect(
          (await member.request(method, `/v1/events/${id}/${path}`, { body })).statusCode,
        ).toBe(403);
      }
    });
  });

  describe('a draft that waited too long', () => {
    it('is not put on sale once its start has passed', async () => {
      const venue = await createVenue();
      const event = (
        await organizer.api(
          'POST',
          '/v1/events',
          eventFor(venue, { startsAt: new Date(t.clock.now().getTime() + 60_000).toISOString() }),
        )
      ).json<EventResponse>();
      t.clock.advance(120);
      const res = await organizer.api('POST', `/v1/events/${event.id}/publish`);
      expect(res.statusCode).toBe(422);
      expect(res.json()).toMatchObject({ code: 'event.starts_in_past' });
    });
  });

  describe('tenancy and permissions', () => {
    it("hides one organization's venues and events from another", async () => {
      const venue = await createVenue();
      const event = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      const rival = await createOrganizer(t, 'rival');

      expect((await rival.api('GET', `/v1/venues/${venue.id}`)).statusCode).toBe(404);
      expect((await rival.api('GET', `/v1/events/${event.id}`)).statusCode).toBe(404);
      expect((await rival.api('POST', `/v1/events/${event.id}/publish`)).statusCode).toBe(404);
      expect((await rival.api('PUT', `/v1/events/${event.id}`, eventFor(venue))).statusCode).toBe(
        404,
      );
      // Cannot build an event on someone else's venue.
      expect((await rival.api('POST', '/v1/events', eventFor(venue))).statusCode).toBe(404);
    });

    it('lets owners change the catalog but stops a plain member', async () => {
      expect(
        (await organizer.owner.request('POST', '/v1/venues', { body: smallTheatre })).statusCode,
      ).toBe(201);

      const member = await inviteMember(t, organizer);
      expect((await member.request('POST', '/v1/venues', { body: smallTheatre })).statusCode).toBe(
        403,
      );
      const venue = await createVenue();
      const event = (
        await organizer.api('POST', '/v1/events', eventFor(venue))
      ).json<EventResponse>();
      expect(
        (await member.request('PUT', `/v1/events/${event.id}`, { body: eventFor(venue) }))
          .statusCode,
      ).toBe(403);
      expect(
        (await member.request('PUT', `/v1/venues/${venue.id}/map`, { body: { sections: [] } }))
          .statusCode,
      ).toBe(403);
      expect(
        (
          await member.request('PUT', `/v1/venues/${venue.id}/place`, {
            body: { address: null, coordinates: null, gates: [] },
          })
        ).statusCode,
      ).toBe(403);
    });
  });
});
