import { existsSync } from 'node:fs';
import { mkdir, rm, utimes, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Redis } from 'ioredis';
import { Client as Database } from 'pg';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import type {
  AuditLog,
  EventDetails,
  EventSetup,
  Json,
  NewVideo,
  ShowDates,
  Video,
  VideoFile,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { VIDEOS_ARE_ON } from '@/common/constants/media.js';
import { DB } from '@/common/db/db.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Db } from '@/common/types/db.js';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { FilesService } from '@/modules/media/services/files.service.js';
import { VideosService } from '@/modules/media/services/videos.service.js';
import { FileQueue } from '@/worker/services/file-queue.js';
import { VideoChecker } from '@/worker/services/video-checker.js';
import { eventually } from '@test/checkout-driver.js';
import { heldFfmpeg, makeClip } from '@test/clips.js';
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

const MINUTE = 60;
const HOUR = 3_600;
const DAY = 86_400;
/** For the longest clip here, on a machine with other work. */
const LONG_MS = 90_000;

describe('videos (e2e)', () => {
  let storage: Awaited<ReturnType<typeof startStorage>>;
  let t: TestApp;
  let organizer: Organizer;
  let venue: VenueResponse;
  let clip: Buffer<ArrayBuffer>;
  let long: Buffer<ArrayBuffer>;
  const running: { stop: () => Promise<void> }[] = [];

  /** The part of the worker that makes videos, on this storage or on one that is down, with these programs or without. */
  const startChecker = (env: object = storage.env, workMs?: number) => {
    const stopping = new AbortController();
    const its = { ...testEnv(), ...env };
    const itsStorage = new MediaStorage(its);
    const checker = new VideoChecker(
      its,
      t.app.get<Redis>(VALKEY),
      new FileQueue(t.clock, t.app.get<Db>(DB), t.app.get(TenantDb), itsStorage),
      itsStorage,
    );
    const run = checker.run(stopping.signal, workMs);
    const started = {
      run,
      stop: () => {
        stopping.abort();
        return run;
      },
    };
    running.push(started);
    return started;
  };
  const videosAre = (on: boolean) =>
    on
      ? t.app.get<Redis>(VALKEY).set(VIDEOS_ARE_ON, '1')
      : t.app.get<Redis>(VALKEY).del(VIDEOS_ARE_ON);

  beforeAll(async () => {
    storage = await startStorage();
    // A part of Valkey of its own, because these tests also turn videos off
    t = await createTestApp([], { ...storage.env, VALKEY_URL: `${inject('valkeyUrl')}/9` });
    await videosAre(true);
    organizer = await createOrganizer(t, 'videos');
    await approve(organizer);
    venue = (
      await organizer.api('POST', '/v1/venues', { ...smallTheatre, city: 'Pune' })
    ).json<VenueResponse>();
    clip = await makeClip({ size: '1280x720' });
    long = await makeClip({ size: '1920x1080', seconds: 40, rate: 30 });
  });
  afterEach(async () => {
    await Promise.all(running.splice(0).map(({ stop }) => stop()));
  });
  afterAll(async () => {
    await t.app.close();
    await storage.stop();
  });

  const ask = async (by: Organizer, type: string, bytes: number) =>
    (await by.api('POST', '/v1/videos', { type, bytes })).json<Json<NewVideo>>();
  const send = async (file: Buffer<ArrayBuffer>, type = 'video/mp4', by = organizer) => {
    const { id, upload } = await ask(by, type, file.length);
    expect(
      (await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file })).status,
    ).toBe(200);
    expect((await by.api('POST', `/v1/videos/${id}/sent`)).json()).toMatchObject({
      id,
      status: 'checking',
    });
    return id;
  };
  const read = async (id: string) =>
    (await organizer.api('GET', `/v1/videos/${id}`)).json<Json<VideoFile>>();
  const checked = (id: string, withinMs?: number) =>
    eventually(
      () => read(id),
      ({ status }) => status !== 'checking',
      withinMs,
    );
  const readyVideo = async () => {
    const id = await send(clip);
    expect(await checked(id)).toMatchObject({ status: 'ready' });
    return id;
  };
  const newEvent = async (more: Record<string, unknown> = {}) =>
    (await organizer.api('POST', '/v1/events', eventFor(venue, more))).json<Json<EventSetup>>();
  const publish = (id: string) => organizer.api('POST', `/v1/events/${id}/publish`);
  const changeVideo = (
    eventId: string,
    videoId: string | null,
    words: string | null = null,
    by = organizer,
    dates = '',
  ) => by.api('PUT', `/v1/events/${eventId}/video${dates}`, { videoId, words });
  const setup = async (id: string) =>
    (await organizer.api('GET', `/v1/events/${id}`)).json<Json<EventSetup>>();
  const seen = async (id: string) =>
    (await t.http.inject({ method: 'GET', url: `/v1/store/${organizer.slug}/events/${id}` })).json<
      Json<EventDetails>
    >();
  const statusOf = async (url: string) => (await fetch(url)).status;
  const filesOf = ({ url, stillUrl }: Video) => [url, stillUrl];
  const said = ({ statusCode, json }: Awaited<ReturnType<Organizer['api']>>) => [
    statusCode,
    json<{ code?: string }>().code,
  ];
  const queued = (ids: string[]) =>
    ownerQuery<{ tries: number; due_at: Date }>(
      'select tries, due_at from video_queue where file_id = any($1)',
      [ids],
    );
  /** Where its files are for everybody, or would be. */
  const publicFilesOf = async (id: string) => {
    const [file] = await ownerQuery<{ published_as: string }>(
      'select published_as from media_files where id = $1',
      [id],
    );
    return ['video.mp4', 'still.webp'].map(
      (name) =>
        `${(storage.env as { MEDIA_PUBLIC_URL: string }).MEDIA_PUBLIC_URL}/${file!.published_as}/${name}`,
    );
  };
  const folderOf = (id: string) => join(tmpdir(), `kataar-video-${id}`);

  it('is sent straight to the storage, made anew, and shown on the page of the event', async () => {
    startChecker();
    const id = await readyVideo();
    const event = await newEvent({ videoId: id, videoWords: 'See you there.' });
    await publish(event.id);
    expect(event.video).toMatchObject({
      id,
      width: 1_280,
      height: 720,
      seconds: 2,
      words: 'See you there.',
    });

    const [video, still] = await Promise.all(filesOf(event.video!).map((url) => fetch(url)));
    expect([
      video!.status,
      video!.headers.get('content-type'),
      video!.headers.get('cache-control'),
    ]).toEqual([200, 'video/mp4', 'public, max-age=31536000, s-maxage=3600, immutable']);
    expect(await sharp(await still!.arrayBuffer()).metadata()).toMatchObject({
      format: 'webp',
      width: 1_280,
      height: 720,
    });
    // A browser asks for a part of it when somebody moves the bar
    const part = await fetch(event.video!.url, { headers: { range: 'bytes=100-199' } });
    expect([part.status, (await part.arrayBuffer()).byteLength]).toEqual([206, 100]);
    expect((await seen(event.id)).video).toEqual(event.video);
    // Whoever sent it knows its id, which is not where it is
    expect(
      await statusOf(
        `${(storage.env as { MEDIA_PUBLIC_URL: string }).MEDIA_PUBLIC_URL}/${id}/video.mp4`,
      ),
    ).toBe(404);
  });

  it('keeps the original from everybody, and only until it is made anew', async () => {
    const id = await send(clip);
    expect(await statusOf(`${storage.env.MEDIA_STORAGE_URL}/uploads/${id}`)).toBe(403);
    startChecker();
    await checked(id);
    const mine = new MediaStorage({ ...testEnv(), ...storage.env });
    expect(
      await eventually(
        () => mine.readUpload(id),
        (left) => left === null,
      ),
    ).toBeNull();
  });

  it('takes the one file that was asked for, of a kind and a size that we take', async () => {
    const { upload } = await ask(organizer, 'video/mp4', clip.length);
    expect(new URL(upload.url).searchParams.get('X-Amz-Expires')).toBe('3600');
    const put = async (type: string, body: Buffer<ArrayBuffer>) =>
      (await fetch(upload.url, { method: 'PUT', headers: { 'content-type': type }, body })).status;
    expect(await put('video/mp4', Buffer.concat([clip, clip]))).toBe(403);
    expect(await put('video/webm', clip)).toBe(403);
    expect(await put('video/mp4', clip)).toBe(200);
    for (const wrong of [
      { type: 'video/x-matroska', bytes: 10 },
      { type: 'image/png', bytes: 10 },
      { type: 'video/mp4', bytes: 0 },
      { type: 'video/mp4', bytes: 200 * 1024 * 1024 + 1 },
      {},
    ]) {
      expect((await organizer.api('POST', '/v1/videos', wrong)).statusCode).toBe(400);
    }
  });

  it('is refused with the reason when it is none, too long or never came, and no event can show it', async () => {
    startChecker();
    const renamed = await send(
      Buffer.from(
        await sharp({ create: { width: 300, height: 300, channels: 3, background: '#0f7f8c' } })
          .png()
          .toBuffer(),
      ),
    );
    const tooLong = await send(
      await makeClip({ seconds: 61, rate: 1, size: '128x72', sound: false }),
    );
    const { id: never } = await ask(organizer, 'video/mp4', 100);
    await organizer.api('POST', `/v1/videos/${never}/sent`);
    expect(await checked(renamed)).toEqual({
      id: renamed,
      status: 'refused',
      problem: 'not_a_video',
      video: null,
    });
    expect(await checked(tooLong)).toMatchObject({ status: 'refused', problem: 'too_long' });
    expect(await checked(never)).toMatchObject({ status: 'refused', problem: 'missing' });
    const event = await newEvent();
    for (const id of [renamed, tooLong, never]) {
      expect(said(await changeVideo(event.id, id))).toEqual([422, 'media.not_ready']);
    }
    expect(
      said(await organizer.api('POST', '/v1/events', eventFor(venue, { videoId: renamed }))),
    ).toEqual([422, 'media.not_ready']);
  });

  it('is never unpacked when it says that it is packed', async () => {
    const packed = gzipSync(Buffer.alloc(50 * 1024 * 1024));
    const { id, upload } = await ask(organizer, 'video/mp4', packed.length);
    expect(
      (
        await fetch(upload.url, {
          method: 'PUT',
          headers: { ...upload.headers, 'content-encoding': 'gzip' },
          body: packed,
        })
      ).status,
    ).toBe(200);
    await organizer.api('POST', `/v1/videos/${id}/sent`);
    startChecker();
    expect(await checked(id)).toMatchObject({ status: 'refused', problem: 'missing' });
  });

  it('is no picture, and a picture is no video', async () => {
    startChecker();
    const id = await readyVideo();
    const event = await newEvent();
    expect((await organizer.api('GET', `/v1/pictures/${id}`)).statusCode).toBe(404);
    expect(
      (await organizer.api('PUT', `/v1/events/${event.id}/poster`, { pictureId: id })).statusCode,
    ).toBe(404);
    const picture = (
      await organizer.api('POST', '/v1/pictures', { type: 'image/png', bytes: 10 })
    ).json<{ id: string }>().id;
    expect((await changeVideo(event.id, picture)).statusCode).toBe(404);
  });

  it('waits its turn when three of an organizer are being prepared, and pictures do not wait for it', async () => {
    const eager = await createOrganizer(t, 'eager');
    const asked = await Promise.all(Array.from({ length: 5 }, () => ask(eager, 'video/mp4', 10)));
    const answers = await Promise.all(
      asked.map(({ id }) => eager.api('POST', `/v1/videos/${id}/sent`)),
    );
    expect(answers.filter(({ statusCode }) => statusCode === 200)).toHaveLength(3);
    expect(said(answers.find(({ statusCode }) => statusCode !== 200)!)).toEqual([
      422,
      'media.still_checking',
    ]);
    const picture = (
      await eager.api('POST', '/v1/pictures', { type: 'image/png', bytes: 10 })
    ).json<{ id: string }>().id;
    expect((await eager.api('POST', `/v1/pictures/${picture}/sent`)).statusCode).toBe(200);
  });

  it('is found by nobody else, and changed by nobody who may not change events', async () => {
    startChecker();
    const id = await readyVideo();
    const event = await newEvent();
    const stranger = await createOrganizer(t, 'stranger');
    const theirVenue = (
      await stranger.api('POST', '/v1/venues', smallTheatre)
    ).json<VenueResponse>();
    const theirs = (await stranger.api('POST', '/v1/events', eventFor(theirVenue))).json<
      Json<EventSetup>
    >();
    expect((await stranger.api('GET', `/v1/videos/${id}`)).statusCode).toBe(404);
    expect((await stranger.api('POST', `/v1/videos/${id}/sent`)).statusCode).toBe(404);
    expect((await changeVideo(theirs.id, id, null, stranger)).statusCode).toBe(404);
    expect((await changeVideo(event.id, null, null, stranger)).statusCode).toBe(404);

    const guard = await inviteMember(t, organizer, 'gate_staff');
    expect(
      (await guard.request('POST', '/v1/videos', { body: { type: 'video/mp4', bytes: 10 } }))
        .statusCode,
    ).toBe(403);
    expect((await guard.request('GET', `/v1/videos/${id}`)).statusCode).toBe(403);
    expect(
      (
        await guard.request('PUT', `/v1/events/${event.id}/video`, {
          body: { videoId: id, words: null },
        })
      ).statusCode,
    ).toBe(403);
  });

  it('can be changed and taken away while the event sells, and the activity says so', async () => {
    startChecker();
    const [first, second] = [await readyVideo(), await readyVideo()];
    const event = await newEvent({ videoId: first });
    await publish(event.id);
    expect(
      (await changeVideo(event.id, second, ' Come! ')).json<Json<EventSetup>>().video,
    ).toMatchObject({ id: second, words: 'Come!' });
    const last = (await organizer.owner.request('GET', '/v1/audit-events?limit=1')).json<
      Json<AuditLog>
    >().data[0];
    expect(last).toMatchObject({
      action: 'event.video_changed',
      metadata: { videoId: second, videoBefore: first },
    });
    expect(
      (await changeVideo(event.id, second, null)).json<Json<EventSetup>>().video,
    ).toMatchObject({ id: second, words: null });
    expect(
      (await changeVideo(event.id, null, 'Nobody says this')).json<Json<EventSetup>>().video,
    ).toBeNull();
    expect((await changeVideo(event.id, second, 'x'.repeat(2_001))).statusCode).toBe(400);
    expect((await organizer.api('PUT', `/v1/events/${event.id}/video`, {})).statusCode).toBe(400);
  });

  it('stays when a draft is changed by somebody who does not speak of it, and counts as a change of the event', async () => {
    startChecker();
    const id = await readyVideo();
    const draft = await newEvent();
    const { version } = (await changeVideo(draft.id, id)).json<Json<EventSetup>>();
    expect(version).not.toBe(draft.version);
    const change = async (more: Record<string, unknown>) =>
      (await organizer.api('PUT', `/v1/events/${draft.id}`, eventFor(venue, more))).json<
        Json<EventSetup>
      >().video?.id;
    expect(await change({ name: 'Second Night' })).toBe(id);
    expect(await change({ videoId: null })).toBeUndefined();
    expect(await change({ videoId: id })).toBe(id);
  });

  it('is shared by the dates of a series, and goes when the last of them lets go of it', async () => {
    startChecker();
    const id = await readyVideo();
    const { url } = (await read(id)).video!;
    const start = Date.now() + 30 * DAY * 1_000;
    const day = (n: number) => new Date(start + n * DAY * 1_000).toISOString();
    const first = await newEvent({
      startsAt: day(0),
      videoId: id,
      moreDates: [{ startsAt: day(1) }],
    });
    const dates = (await organizer.api('GET', `/v1/events/${first.id}/dates`))
      .json<Json<ShowDates>>()
      .shows.map((show) => show.id);
    expect(dates).toHaveLength(2);
    const other = dates.find((date) => date !== first.id)!;
    expect((await setup(other)).video?.id).toBe(id);

    await changeVideo(first.id, null);
    t.clock.advance(2 * HOUR);
    await eventually(async () => (await queued([id])).length === 0);
    expect(await statusOf(url)).toBe(200);
    // From any date for all of them
    const next = await readyVideo();
    await changeVideo(first.id, next, 'Both nights', organizer, '?dates=coming');
    expect((await setup(other)).video).toMatchObject({ id: next, words: 'Both nights' });
    t.clock.advance(2 * HOUR);
    expect(
      await eventually(
        () => statusOf(url),
        (status) => status === 404,
      ),
    ).toBe(404);
  });

  it('is deleted when nobody uses it for a day, or an hour after it was replaced', async () => {
    startChecker();
    const [unused, used, replaced] = [await readyVideo(), await readyVideo(), await readyVideo()];
    const videos = await Promise.all(
      [unused, used, replaced].map(async (id) => (await read(id)).video!),
    );
    const event = await newEvent({ videoId: replaced });
    await changeVideo(event.id, used);
    t.clock.advance(HOUR + 60);
    expect(
      await eventually(
        async () => (await organizer.api('GET', `/v1/videos/${replaced}`)).statusCode === 404,
      ),
    ).toBe(true);
    expect((await read(unused)).status).toBe('ready');
    t.clock.advance(DAY);
    await eventually(async () => (await queued([unused, used, replaced])).length === 0);
    const left = await Promise.all(
      videos.map((video) => Promise.all(filesOf(video).map(statusOf))),
    );
    expect(left).toEqual([
      [404, 404],
      [200, 200],
      [404, 404],
    ]);
  });

  it('leaves every event of its organizer when Kataar takes it down, and cannot be chosen again', async () => {
    startChecker();
    const id = await readyVideo();
    const { url } = (await read(id)).video!;
    const shown = [
      await newEvent({ videoId: id, videoWords: 'Hello' }),
      await newEvent({ videoId: id }),
    ];
    for (const event of shown) {
      await publish(event.id);
    }
    await t.app.get(ModerationService).takeDownVideo(shown[0]!.id);
    for (const event of shown) {
      expect((await seen(event.id)).video).toBeNull();
      expect((await changeVideo(event.id, id)).statusCode).toBe(404);
    }
    t.clock.advance(HOUR + 60);
    expect(
      await eventually(
        () => statusOf(url),
        (status) => status === 404,
      ),
    ).toBe(404);
  });

  it(
    'is begun again at once when the worker is stopped in the middle of it, and nothing half-done is left',
    { timeout: 2 * LONG_MS },
    async () => {
      const id = await send(long);
      const first = startChecker();
      expect(await eventually(async () => existsSync(join(folderOf(id), 'made.mp4')))).toBe(true);
      await first.stop();
      expect(existsSync(folderOf(id))).toBe(false);
      expect((await read(id)).status).toBe('checking');
      // It does not count as a try, or a few releases in a busy hour would refuse it
      expect((await queued([id]))[0]).toMatchObject({ tries: 0 });
      expect(await Promise.all((await publicFilesOf(id)).map(statusOf))).toEqual([404, 404]);
      // No minute of this clock goes by
      startChecker();
      expect(await checked(id, LONG_MS)).toMatchObject({ status: 'ready', video: { seconds: 40 } });
    },
  );

  it('is taken over by the next worker after a while when the first one never comes back with it', async () => {
    const { ffmpeg, remove } = await heldFfmpeg();
    try {
      const id = await send(clip);
      const before = t.clock.now().getTime();
      const first = startChecker({ ...storage.env, FFMPEG_PATH: ffmpeg });
      // It has it in hand, and its files lie where the next one works
      expect(await eventually(async () => existsSync(join(folderOf(id), 'sent')))).toBe(true);
      const [inHand] = await queued([id]);
      expect(Math.round((inHand!.due_at.getTime() - before) / (MINUTE * 1_000))).toBe(15);

      startChecker();
      const other = await readyVideo();
      expect([(await read(other)).status, (await read(id)).status]).toEqual(['ready', 'checking']);
      t.clock.advance(15 * MINUTE + 5);
      expect(await checked(id)).toMatchObject({ status: 'ready' });
      // One that wakes up later has no say in it any more
      await first.stop();
      expect((await queued([id]))[0]!.due_at.getTime()).toBeGreaterThan(
        t.clock.now().getTime() + 23 * HOUR * 1_000,
      );
    } finally {
      await remove();
    }
  });

  it('is given up at once when it takes longer than it may, because it would the next time too', async () => {
    const { ffmpeg, remove } = await heldFfmpeg();
    try {
      const id = await send(clip);
      startChecker({ ...storage.env, FFMPEG_PATH: ffmpeg }, 1_000);
      // A second try would come after this clock has moved, and nobody moves it
      expect(await checked(id)).toMatchObject({ status: 'refused', problem: 'too_slow' });
      expect(existsSync(folderOf(id))).toBe(false);
    } finally {
      await remove();
    }
  });

  it('leaves no folder on the machine, whatever became of the worker that made it', async () => {
    const [left, inUse] = [
      folderOf('00000000-0000-4000-8000-000000000001'),
      folderOf('00000000-0000-4000-8000-000000000002'),
    ];
    try {
      for (const folder of [left, inUse]) {
        await mkdir(folder, { recursive: true });
      }
      await writeFile(join(left, 'sent'), 'What somebody sent');
      const anHourAgo = new Date(Date.now() - HOUR * 1_000);
      await utimes(left, anHourAgo, anHourAgo);
      startChecker();
      expect(await eventually(() => !existsSync(left))).toBe(true);
      // Another worker on this machine may be busy with it
      expect(existsSync(inUse)).toBe(true);
    } finally {
      for (const folder of [left, inUse]) {
        await rm(folder, { recursive: true, force: true });
      }
    }
  });

  it('waits behind one video of each other organizer, and not behind all that one of them sent', async () => {
    const [eager, late] = [await createOrganizer(t, 'eager'), await createOrganizer(t, 'late')];
    const sentBy = async (by: Organizer) => {
      const { id } = await ask(by, 'video/mp4', 10);
      expect((await by.api('POST', `/v1/videos/${id}/sent`)).statusCode).toBe(200);
      return id;
    };
    const files = [
      await sentBy(eager),
      await sentBy(eager),
      await sentBy(eager),
      await sentBy(late),
    ];
    startChecker();
    const inTurn = await eventually(
      () =>
        ownerQuery<{ org_id: string }>(
          'select org_id from video_queue where file_id = any($1) and taken_at is not null order by taken_at',
          [files],
        ),
      (taken) => taken.length === 4,
    );
    expect(inTurn.map(({ org_id }) => org_id)).toEqual([
      eager.orgId,
      late.orgId,
      eager.orgId,
      eager.orgId,
    ]);
  });

  it('is not lost when it arrives at the moment in which the worker gives up waiting for it', async () => {
    const { id, upload } = await ask(organizer, 'video/mp4', clip.length);
    expect(
      (await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: clip })).status,
    ).toBe(200);
    const taking = new Database({ connectionString: inject('ownerDatabaseUrl') });
    await taking.connect();
    try {
      await taking.query('begin');
      await taking.query('select 1 from media_files where id = $1 for update', [id]);
      t.clock.advance(2 * HOUR + 5);
      const now = t.clock.now().getTime();
      startChecker();
      // The worker has it in hand, has read that it never came, and waits for the row
      await eventually(async () => (await queued([id]))[0]!.due_at.getTime() > now);
      await vi.waitFor(async () => {
        const { rows } = await taking.query(
          'select 1 from pg_stat_activity where application_name = $1 and pg_backend_pid() = any(pg_blocking_pids(pid))',
          [t.connectionName],
        );
        expect(rows).not.toHaveLength(0);
      }, 5_000);
      await taking.query("update media_files set status = 'checking' where id = $1", [id]);
      await taking.query('update video_queue set due_at = $2, tries = 0 where file_id = $1', [
        id,
        t.clock.now(),
      ]);
      await taking.query('commit');
      expect(await checked(id)).toMatchObject({ status: 'ready' });
    } finally {
      await taking.end();
    }
  });

  it('is given up when it stops the worker again and again', async () => {
    const id = await send(clip);
    await ownerQuery('update video_queue set tries = 8 where file_id = $1', [id]);
    startChecker();
    expect(await checked(id)).toMatchObject({ status: 'refused', problem: 'failed' });
  });

  it('waits for a storage that is down', async () => {
    const id = await send(clip);
    const broken = startChecker({ ...storage.env, MEDIA_STORAGE_URL: 'http://127.0.0.1:1' });
    await eventually(async () => (await queued([id]))[0]!.tries > 0);
    expect((await read(id)).status).toBe('checking');
    await broken.stop();
    startChecker();
    t.clock.advance(60);
    expect(await checked(id)).toMatchObject({ status: 'ready' });
  });

  it('is refused when the storage hands out more than was signed for', async () => {
    const id = await send(clip);
    const part = Buffer.alloc(8 * 1024 * 1024);
    const generous = createServer((request, answer) => {
      let left = request.method === 'GET' ? 26 : 0;
      const more = () => {
        while (left > 0) {
          left -= 1;
          if (!answer.write(part)) {
            return void answer.once('drain', more);
          }
        }
        answer.end();
      };
      more();
    });
    await new Promise<void>((done) => generous.listen(0, '127.0.0.1', done));
    try {
      startChecker({
        ...storage.env,
        MEDIA_STORAGE_URL: `http://127.0.0.1:${(generous.address() as AddressInfo).port}`,
      });
      expect(await checked(id)).toMatchObject({ status: 'refused', problem: 'missing' });
    } finally {
      await Promise.all(running.splice(0).map(({ stop }) => stop()));
      generous.closeAllConnections();
      generous.close();
    }
  });

  it('is off without the programs for it, which is said before anybody sends 200 MB, and pictures go on', async () => {
    await videosAre(false);
    try {
      startChecker({ ...storage.env, FFMPEG_PATH: '/nowhere/ffmpeg' });
      const refused = await organizer.api('POST', '/v1/videos', { type: 'video/mp4', bytes: 10 });
      expect([refused.statusCode, refused.json()]).toEqual([
        503,
        expect.objectContaining({
          code: 'media.videos_off',
          message: expect.stringContaining('Videos are switched off here'),
        }),
      ]);
      expect(
        (await organizer.api('POST', '/v1/pictures', { type: 'image/png', bytes: 10 })).statusCode,
      ).toBe(201);
      startChecker();
      expect(
        await eventually(
          async () =>
            (await organizer.api('POST', '/v1/videos', { type: 'video/mp4', bytes: 10 }))
              .statusCode === 201,
        ),
      ).toBe(true);
      // Said again and again while there is one, and forgotten once there is none
      const left = await t.app.get<Redis>(VALKEY).ttl(VIDEOS_ARE_ON);
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThanOrEqual(600);
    } finally {
      await videosAre(true);
    }
  });

  it('is deleted also by a worker without the programs, which leaves the ones to prepare to others', async () => {
    const able = startChecker();
    const unused = await readyVideo();
    const files = await publicFilesOf(unused);
    await able.stop();
    t.clock.advance(DAY + MINUTE);
    const waiting = await send(clip);
    const before = t.clock.now().getTime();
    const without = startChecker({ ...storage.env, FFMPEG_PATH: '/nowhere/ffmpeg' });
    expect(
      await eventually(
        () => Promise.all(files.map(statusOf)),
        (each) => each.every((status) => status === 404),
      ),
    ).toEqual([404, 404]);
    // Given back for a moment, which is no try
    const [back] = await eventually(
      () => queued([waiting]),
      ([row]) => row!.tries === 0 && row!.due_at.getTime() > before + 30_000,
    );
    expect(back!.due_at.getTime()).toBeLessThan(before + 2 * MINUTE * 1_000);
    await without.stop();
    expect((await read(waiting)).status).toBe('checking');
    startChecker();
    t.clock.advance(2 * MINUTE);
    expect(await checked(waiting)).toMatchObject({ status: 'ready' });
  });

  it('is not asked for while nobody can say whether videos are on', async () => {
    const [away, hiccup] = [
      new Redis('redis://127.0.0.1:1', { lazyConnect: true }),
      { status: 'ready', exists: () => Promise.reject(new Error('Connection is closed')) },
    ];
    for (const valkey of [away, hiccup as unknown as Redis]) {
      const videos = new VideosService(
        t.app.get(TenantDb),
        t.app.get(MediaStorage),
        t.app.get(FilesService, { strict: false }),
        valkey,
      );
      await expect(videos.assertOn()).rejects.toMatchObject({
        name: 'UnavailableError',
        code: 'media.videos_unknown',
      });
    }
  });

  it('ends at 200 for an organization, which leaves room for its pictures', async () => {
    const collector = await createOrganizer(t, 'collector');
    const add = (count: number, status: string, problem: string | null, hoursAgo: number) =>
      ownerQuery(
        `insert into media_files (org_id, kind, status, problem, published_as, width, height, seconds, created_at)
         select $1, 'video', $2, $3, gen_random_uuid(), 640, 360, 5, $4::timestamptz - make_interval(hours => $5) from generate_series(1, $6)`,
        [collector.orgId, status, problem, t.clock.now().toISOString(), hoursAgo, count],
      );
    await add(199, 'ready', null, 300);
    // Files that never came or were refused take no room, although a greeting still names them
    await add(5, 'refused', 'not_a_video', 1);
    await add(5, 'waiting', null, 3);
    expect(
      (await collector.api('POST', '/v1/videos', { type: 'video/mp4', bytes: 1 })).statusCode,
    ).toBe(201);
    expect(
      said(await collector.api('POST', '/v1/videos', { type: 'video/mp4', bytes: 1 })),
    ).toEqual([422, 'media.too_many']);
    expect(
      (await collector.api('POST', '/v1/pictures', { type: 'image/png', bytes: 1 })).statusCode,
    ).toBe(201);
  });

  // The last one: nothing after it has a storage
  it('has no part in selling, which goes on while the storage is gone', async () => {
    const checker = startChecker();
    const event = await newEvent({ videoId: await readyVideo() });
    await checker.stop();
    await storage.stop();
    expect((await publish(event.id)).statusCode).toBe(200);
    const details = await seen(event.id);
    expect(details.video).toEqual(event.video);
    const floor = details.sections.find(({ kind }) => kind === 'general_admission')!;
    const buyer = await signInWithCode(t, 'video-storage-is-gone@example.com');
    const hold = await buyer.request(
      'POST',
      `/v1/store/${organizer.slug}/events/${event.id}/holds`,
      { body: { generalAdmission: [{ sectionId: floor.id, quantity: 2 }] } },
    );
    expect(hold.statusCode).toBe(201);
  });
});
