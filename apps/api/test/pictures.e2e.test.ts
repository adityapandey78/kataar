import { gzipSync } from 'node:zlib';
import { Client as Database } from 'pg';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import {
  type Discovery,
  type EventDetails,
  type EventSetup,
  type Json,
  MAX_PERFORMERS,
  MAX_SPONSORS,
  type NewPicture,
  type Picture,
  type PictureFile,
  type ShowSales,
  type StoreHome,
} from '@kataar/shared';
import { MAX_FILES_PER_ORGANIZATION } from '@/common/constants/media.js';
import { DB } from '@/common/db/db.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Db } from '@/common/types/db.js';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { FileQueue } from '@/worker/services/file-queue.js';
import { PictureChecker } from '@/worker/services/picture-checker.js';
import { eventually } from '@test/checkout-driver.js';
import { eventFor, smallTheatre, type VenueResponse } from '@test/fixtures.js';
import { startStorage } from '@test/storage-container.js';
import {
  approve,
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  testEnv,
} from '@test/support.js';

const DAY = 86_400;
const HOUR = 3_600;

describe('pictures (e2e)', () => {
  let storage: Awaited<ReturnType<typeof startStorage>>;
  let t: TestApp;
  let organizer: Organizer;
  let venue: VenueResponse;
  let poster: Buffer<ArrayBuffer>;
  const running: { stop: () => Promise<void> }[] = [];

  /** The part of the worker that checks pictures, on this storage or on one that is down. */
  const startChecker = (env: object = storage.env) => {
    const stopping = new AbortController();
    const itsStorage = new MediaStorage({ ...testEnv(), ...env });
    const checker = new PictureChecker(
      new FileQueue(t.clock, t.app.get<Db>(DB), t.app.get(TenantDb), itsStorage),
      itsStorage,
    );
    const run = checker.run(stopping.signal);
    const started = {
      stop: () => {
        stopping.abort();
        return run;
      },
    };
    running.push(started);
    return started;
  };

  beforeAll(async () => {
    storage = await startStorage();
    t = await createTestApp([], storage.env);
    organizer = await createOrganizer(t, 'pictures');
    await approve(organizer);
    venue = (
      await organizer.api('POST', '/v1/venues', { ...smallTheatre, city: 'Pune' })
    ).json<VenueResponse>();
    poster = Buffer.from(
      await sharp({ create: { width: 800, height: 1_000, channels: 3, background: '#0f7f8c' } })
        .png()
        .toBuffer(),
    );
  });
  afterEach(async () => {
    await Promise.all(running.splice(0).map(({ stop }) => stop()));
  });
  afterAll(async () => {
    await t.app.close();
    await storage.stop();
  });

  const ask = async (by: Organizer, type: string, bytes: number) =>
    (await by.api('POST', '/v1/pictures', { type, bytes })).json<Json<NewPicture>>();
  const send = async (file: Buffer<ArrayBuffer>, type = 'image/png', by = organizer) => {
    const { id, upload } = await ask(by, type, file.length);
    expect(
      (await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file })).status,
    ).toBe(200);
    expect((await by.api('POST', `/v1/pictures/${id}/sent`)).json()).toMatchObject({
      id,
      status: 'checking',
    });
    return id;
  };
  const read = async (id: string) =>
    (await organizer.api('GET', `/v1/pictures/${id}`)).json<Json<PictureFile>>();
  const checked = (id: string) =>
    eventually(
      () => read(id),
      ({ status }) => status !== 'checking',
    );
  const readyPicture = async () => {
    const id = await send(poster);
    expect(await checked(id)).toMatchObject({ status: 'ready' });
    return id;
  };
  const newEvent = async (more: Record<string, unknown> = {}) =>
    (await organizer.api('POST', '/v1/events', eventFor(venue, more))).json<Json<EventSetup>>();
  const publish = (id: string) => organizer.api('POST', `/v1/events/${id}/publish`);
  const changePoster = (eventId: string, pictureId: string | null, by = organizer) =>
    by.api('PUT', `/v1/events/${eventId}/poster`, { pictureId });
  const statusOf = async (url: string) => (await fetch(url)).status;
  const filesOf = ({ sizes, shareUrl }: Picture) => [...sizes.map(({ url }) => url), shareUrl];
  const said = ({ statusCode, json }: Awaited<ReturnType<Organizer['api']>>) => [
    statusCode,
    json<{ code?: string }>().code,
  ];

  it('is sent straight to the storage, drawn anew, and shown wherever the event is', async () => {
    startChecker();
    const id = await readyPicture();
    const event = await newEvent({ posterId: id });
    await publish(event.id);
    expect(event.poster).toMatchObject({
      id,
      width: 800,
      height: 1_000,
      sizes: [{ width: 320 }, { width: 640 }, { width: 800 }],
    });

    for (const { url, width } of event.poster!.sizes) {
      const answer = await fetch(url);
      expect([
        answer.status,
        answer.headers.get('content-type'),
        answer.headers.get('cache-control'),
      ]).toEqual([200, 'image/webp', 'public, max-age=31536000, s-maxage=3600, immutable']);
      expect(await sharp(await answer.arrayBuffer()).metadata()).toMatchObject({
        format: 'webp',
        width,
      });
    }
    expect(
      await sharp(await (await fetch(event.poster!.shareUrl)).arrayBuffer()).metadata(),
    ).toMatchObject({ format: 'jpeg', width: 1_200, height: 630 });

    const store = `/v1/store/${organizer.slug}`;
    const get = async <T>(url: string) =>
      (await t.http.inject({ method: 'GET', url })).json<Json<T>>();
    expect((await get<EventDetails>(`${store}/events/${event.id}`)).poster).toEqual(event.poster);
    expect(
      (await get<StoreHome>(store)).events.find((listed) => listed.id === event.id)?.poster,
    ).toEqual(event.poster);
    expect(
      (await get<Discovery>('/v1/discover?city=pune')).events.find(
        (listed) => listed.id === event.id,
      )?.poster,
    ).toEqual(event.poster);
    expect(
      (await organizer.api('GET', `/v1/events/${event.id}/sales`)).json<Json<ShowSales>>().show
        .poster,
    ).toEqual(event.poster);
  });

  it('keeps the original from everybody, and only until it is checked', async () => {
    const id = await send(poster);
    const original = `${storage.env.MEDIA_STORAGE_URL}/uploads/${id}`;
    expect(await statusOf(original)).toBe(403);
    const mine = new MediaStorage({ ...testEnv(), ...storage.env });
    expect(await mine.readUpload(id)).toHaveLength(poster.length);
    startChecker();
    await checked(id);
    expect(
      await eventually(
        () => mine.readUpload(id),
        (left) => left === null,
      ),
    ).toBeNull();
  });

  it('takes the one file that was asked for, at that address only', async () => {
    const { upload } = await ask(organizer, 'image/png', poster.length);
    expect(new URL(upload.url).searchParams.get('X-Amz-Expires')).toBe('600');
    const put = async (url: string, type: string, body: Buffer<ArrayBuffer>) =>
      (await fetch(url, { method: 'PUT', headers: { 'content-type': type }, body })).status;
    expect(await put(upload.url, 'image/png', Buffer.concat([poster, poster]))).toBe(403);
    expect(await put(upload.url, 'image/svg+xml', poster)).toBe(403);
    expect(
      await put(upload.url.replace(/uploads\/[^?]+/, 'uploads/other'), 'image/png', poster),
    ).toBe(403);
    expect(await put(upload.url, 'image/png', poster)).toBe(200);
    for (const wrong of [
      { type: 'image/svg+xml', bytes: 10 },
      { type: 'image/png', bytes: 0 },
      { type: 'image/png', bytes: 10 * 1024 * 1024 + 1 },
      {},
    ]) {
      expect((await organizer.api('POST', '/v1/pictures', wrong)).statusCode).toBe(400);
    }
  });

  it('refuses what is no picture, or never came, and no event can show it', async () => {
    startChecker();
    const svg = await send(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    );
    const { id: never } = await ask(organizer, 'image/png', 100);
    await organizer.api('POST', `/v1/pictures/${never}/sent`);
    expect(await checked(svg)).toEqual({
      id: svg,
      status: 'refused',
      problem: 'not_a_picture',
      picture: null,
    });
    expect(await checked(never)).toMatchObject({ status: 'refused', problem: 'missing' });
    const event = await newEvent();
    for (const id of [svg, never]) {
      expect(said(await changePoster(event.id, id))).toEqual([422, 'media.not_ready']);
    }
    expect(
      said(await organizer.api('POST', '/v1/events', eventFor(venue, { posterId: svg }))),
    ).toEqual([422, 'media.not_ready']);
  });

  it('never unfolds a file that says it is packed, which could be a thousand times its size', async () => {
    const packed = gzipSync(Buffer.alloc(50 * 1024 * 1024));
    const { id, upload } = await ask(organizer, 'image/png', packed.length);
    expect(
      (
        await fetch(upload.url, {
          method: 'PUT',
          headers: { ...upload.headers, 'content-encoding': 'gzip' },
          body: packed,
        })
      ).status,
    ).toBe(200);
    expect(await new MediaStorage({ ...testEnv(), ...storage.env }).readUpload(id)).toBeNull();
  });

  it('is checked once, however often we hear that it was sent', async () => {
    startChecker();
    const id = await readyPicture();
    expect((await organizer.api('POST', `/v1/pictures/${id}/sent`)).json()).toMatchObject({
      id,
      status: 'ready',
    });
  });

  it('waits its turn when ten of an organizer are being checked, so that nobody keeps the others waiting', async () => {
    const eager = await createOrganizer(t, 'eager');
    const asked = await Promise.all(Array.from({ length: 12 }, () => ask(eager, 'image/png', 10)));
    const answers = await Promise.all(
      asked.map(({ id }) => eager.api('POST', `/v1/pictures/${id}/sent`)),
    );
    expect(answers.filter(({ statusCode }) => statusCode === 200)).toHaveLength(10);
    const late = answers.find(({ statusCode }) => statusCode !== 200)!;
    expect(said(late)).toEqual([422, 'media.still_checking']);
  });

  it('is found by nobody else, and changed by nobody who may not change events', async () => {
    startChecker();
    const id = await readyPicture();
    const event = await newEvent();
    const stranger = await createOrganizer(t, 'stranger');
    const strangersVenue = (
      await stranger.api('POST', '/v1/venues', smallTheatre)
    ).json<VenueResponse>();
    const theirs = (await stranger.api('POST', '/v1/events', eventFor(strangersVenue))).json<
      Json<EventSetup>
    >();
    expect((await stranger.api('GET', `/v1/pictures/${id}`)).statusCode).toBe(404);
    expect((await stranger.api('POST', `/v1/pictures/${id}/sent`)).statusCode).toBe(404);
    expect((await changePoster(theirs.id, id, stranger)).statusCode).toBe(404);
    expect((await changePoster(event.id, null, stranger)).statusCode).toBe(404);

    const guard = await inviteMember(t, organizer, 'gate_staff');
    expect(
      (await guard.request('POST', '/v1/pictures', { body: { type: 'image/png', bytes: 10 } }))
        .statusCode,
    ).toBe(403);
    expect((await guard.request('POST', `/v1/pictures/${id}/sent`)).statusCode).toBe(403);
    expect((await guard.request('GET', `/v1/pictures/${id}`)).statusCode).toBe(403);
    expect(
      (await guard.request('PUT', `/v1/events/${event.id}/poster`, { body: { pictureId: id } }))
        .statusCode,
    ).toBe(403);
  });

  it('can be changed and taken away while the event sells, and the activity says so', async () => {
    startChecker();
    const [first, second] = [await readyPicture(), await readyPicture()];
    const event = await newEvent({ posterId: first });
    await publish(event.id);
    expect((await changePoster(event.id, second)).json<Json<EventSetup>>().poster?.id).toBe(second);
    const last = (await organizer.owner.request('GET', '/v1/audit-events?limit=1')).json<{
      data: { action: string; metadata: unknown }[];
    }>().data[0];
    expect(last).toMatchObject({
      action: 'event.poster_changed',
      metadata: { pictureId: second, pictureBefore: first },
    });
    expect((await changePoster(event.id, null)).json<Json<EventSetup>>().poster).toBeNull();
    expect((await organizer.api('PUT', `/v1/events/${event.id}/poster`, {})).statusCode).toBe(400);
  });

  it('stays when a draft is changed by somebody who does not speak of it', async () => {
    startChecker();
    const id = await readyPicture();
    const draft = await newEvent({ posterId: id });
    const change = async (more: Record<string, unknown>) =>
      (await organizer.api('PUT', `/v1/events/${draft.id}`, eventFor(venue, more))).json<
        Json<EventSetup>
      >().poster?.id;
    expect(await change({ name: 'Second Night' })).toBe(id);
    expect(await change({ posterId: null })).toBeUndefined();
    expect(await change({ posterId: id })).toBe(id);
  });

  it('is deleted when nobody uses it for a day, or an hour after it was replaced', async () => {
    startChecker();
    const [unused, used, replaced] = [
      await readyPicture(),
      await readyPicture(),
      await readyPicture(),
    ];
    const pictures = await Promise.all(
      [unused, used, replaced].map(async (id) => (await read(id)).picture!),
    );
    const event = await newEvent({ posterId: replaced });
    await changePoster(event.id, used);
    t.clock.advance(HOUR + 60);
    expect(
      await eventually(
        async () => (await organizer.api('GET', `/v1/pictures/${replaced}`)).statusCode === 404,
      ),
    ).toBe(true);
    expect((await read(unused)).status).toBe('ready');
    t.clock.advance(DAY);
    await eventually(
      async () => (await organizer.api('GET', `/v1/pictures/${unused}`)).statusCode === 404,
    );
    // The row goes last, and the one of the picture in use has its turn some time after
    await eventually(
      async () =>
        (
          await ownerQuery('select 1 from media_queue where file_id = any($1)', [
            [unused, used, replaced],
          ])
        ).length === 0,
    );
    expect((await read(used)).status).toBe('ready');
    const left = await Promise.all(
      pictures.map((picture) => Promise.all(filesOf(picture).map(statusOf))),
    );
    expect(left.map((statuses) => [...new Set(statuses)])).toEqual([[404], [200], [404]]);
  });

  it('stays while somebody on stage or a sponsor shows it, and goes with the last of them', async () => {
    startChecker();
    const id = await readyPicture();
    const { shareUrl } = (await read(id)).picture!;
    const event = await newEvent({
      performers: [{ name: 'Meera', pictureId: id }],
      sponsors: [{ name: 'Chai Point & Sons', pictureId: id }],
    });
    const change = async (body: object) =>
      expect((await organizer.api('PUT', `/v1/events/${event.id}/people`, body)).statusCode).toBe(
        200,
      );
    const isLookedAt = async () =>
      expect(
        await eventually(
          async () =>
            (await ownerQuery('select 1 from media_queue where file_id = $1', [id])).length === 0,
        ),
      ).toBe(true);
    // A day after it arrived, and an hour after one of the two let go of it
    t.clock.advance(DAY + 60);
    await isLookedAt();
    await change({
      performers: [{ name: 'Meera', pictureId: null }],
      sponsors: [{ name: 'Chai Point & Sons' }],
    });
    t.clock.advance(HOUR + 60);
    await isLookedAt();
    expect([(await read(id)).status, await statusOf(shareUrl)]).toEqual(['ready', 200]);
    await change({ performers: [], sponsors: [] });
    t.clock.advance(HOUR + 60);
    await isLookedAt();
    expect([
      (await organizer.api('GET', `/v1/pictures/${id}`)).statusCode,
      await statusOf(shareUrl),
    ]).toEqual([404, 404]);
  });

  it('leaves every event of its organizer when Kataar takes it down, and cannot be chosen again', async () => {
    startChecker();
    const id = await readyPicture();
    const { shareUrl } = (await read(id)).picture!;
    const shown = [await newEvent({ posterId: id }), await newEvent({ posterId: id })];
    for (const event of shown) {
      await publish(event.id);
    }
    await t.app.get(ModerationService).takeDownPoster(shown[0]!.id);
    for (const event of shown) {
      expect(
        (await organizer.api('GET', `/v1/events/${event.id}`)).json<Json<EventSetup>>().poster,
      ).toBeNull();
      expect((await changePoster(event.id, id)).statusCode).toBe(404);
    }
    t.clock.advance(HOUR + 60);
    expect(
      await eventually(
        () => statusOf(shareUrl),
        (status) => status === 404,
      ),
    ).toBe(404);
  });

  it('stays when an event takes it a moment before the worker would delete it', async () => {
    const first = startChecker();
    const id = await readyPicture();
    const { shareUrl } = (await read(id)).picture!;
    const event = await newEvent();
    await first.stop();
    const taking = new Database({ connectionString: inject('ownerDatabaseUrl') });
    await taking.connect();
    try {
      // As the API does it, and then it stands still
      await taking.query('begin');
      await taking.query('select 1 from media_files where id = $1 for key share', [id]);
      await taking.query(
        'update events set poster_id = $1, poster_width = 800, poster_height = 1000 where id = $2',
        [id, event.id],
      );
      t.clock.advance(DAY + 60);
      startChecker();
      await vi.waitFor(async () => {
        const { rows } = await taking.query(
          'select 1 from pg_stat_activity where application_name = $1 and pg_backend_pid() = any(pg_blocking_pids(pid))',
          [t.connectionName],
        );
        expect(rows).not.toHaveLength(0);
      }, 5_000);
      await taking.query('commit');
    } finally {
      await taking.end();
    }
    expect(
      await eventually(
        async () =>
          (await ownerQuery('select 1 from media_queue where file_id = $1', [id])).length === 0,
      ),
    ).toBe(true);
    expect([(await read(id)).status, await statusOf(shareUrl)]).toEqual(['ready', 200]);
  });

  it('is either shown or deleted when both happen at the same moment, never shown and gone', async () => {
    const first = startChecker();
    const ids: string[] = [];
    for (let i = 0; i < 8; i++) {
      ids.push(await readyPicture());
    }
    const pictures = await Promise.all(ids.map(async (id) => (await read(id)).picture!));
    const drafts = await Promise.all(ids.map(() => newEvent()));
    await first.stop();
    t.clock.advance(DAY + 60);
    startChecker();
    startChecker();
    const taken = await Promise.all(ids.map((id, index) => changePoster(drafts[index]!.id, id)));
    await eventually(
      async () =>
        (await ownerQuery('select 1 from media_queue where file_id = any($1)', [ids])).length === 0,
    );
    for (const [index, { statusCode }] of taken.entries()) {
      expect([200, 404]).toContain(statusCode);
      expect(await statusOf(pictures[index]!.shareUrl)).toBe(statusCode);
    }
  });

  it('waits for a storage that is down', async () => {
    const id = await send(poster);
    const broken = startChecker({ ...storage.env, MEDIA_STORAGE_URL: 'http://127.0.0.1:1' });
    await eventually(
      async () =>
        (await ownerQuery('select 1 from media_queue where file_id = $1 and tries > 0', [id]))
          .length > 0,
    );
    expect((await read(id)).status).toBe('checking');
    await broken.stop();
    startChecker();
    t.clock.advance(60);
    expect(await checked(id)).toMatchObject({ status: 'ready' });
  });

  it('is given up when it stops the worker again and again', async () => {
    const id = await send(poster);
    await ownerQuery('update media_queue set tries = 8 where file_id = $1', [id]);
    startChecker();
    expect(await checked(id)).toMatchObject({ status: 'refused', problem: 'failed' });
  });

  it('ends at a number for each organization, which has room for a hundred full bills', async () => {
    expect(MAX_FILES_PER_ORGANIZATION).toBeGreaterThanOrEqual(
      100 * (1 + MAX_PERFORMERS + MAX_SPONSORS),
    );
    const collector = await createOrganizer(t, 'collector');
    await ownerQuery(
      'insert into media_files (org_id, created_at) select $1, $3 from generate_series(2, $2::int)',
      [collector.orgId, MAX_FILES_PER_ORGANIZATION, t.clock.now().toISOString()],
    );
    expect(
      (await collector.api('POST', '/v1/pictures', { type: 'image/png', bytes: 1 })).statusCode,
    ).toBe(201);
    expect(
      said(await collector.api('POST', '/v1/pictures', { type: 'image/png', bytes: 1 })),
    ).toEqual([422, 'media.too_many']);
  });

  // The last one: nothing after it has a storage
  it('has no part in selling, which goes on while the storage is gone', async () => {
    const checker = startChecker();
    const event = await newEvent({ posterId: await readyPicture() });
    await checker.stop();
    await storage.stop();
    expect((await publish(event.id)).statusCode).toBe(200);
    const address = `/v1/store/${organizer.slug}/events/${event.id}`;
    const seen = (await t.http.inject({ method: 'GET', url: address })).json<Json<EventDetails>>();
    expect(seen.poster).toEqual(event.poster);
    const floor = seen.sections.find(({ kind }) => kind === 'general_admission')!;
    const buyer = await signInWithCode(t, 'storage-is-gone@example.com');
    const hold = await buyer.request('POST', `${address}/holds`, {
      body: { generalAdmission: [{ sectionId: floor.id, quantity: 2 }] },
    });
    expect(hold.statusCode).toBe(201);
  });
});
