import type { Redis } from 'ioredis';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import type {
  AuditLog,
  EventDetails,
  EventSetup,
  Greeting,
  GreetingInvitation,
  Json,
  NewGreeting,
  NewVideo,
  ShowDates,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { VIDEOS_ARE_ON } from '@/common/constants/media.js';
import { DB } from '@/common/db/db.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Db } from '@/common/types/db.js';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { GreetingsService } from '@/modules/greetings/services/greetings.service.js';
import { FileQueue } from '@/worker/services/file-queue.js';
import { VideoChecker } from '@/worker/services/video-checker.js';
import { eventually } from '@test/checkout-driver.js';
import { heldFfmpeg, makeClip } from '@test/clips.js';
import { eventFor, smallTheatre, type VenueResponse } from '@test/fixtures.js';
import { startStorage } from '@test/storage-container.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  type TestApp,
  testEnv,
  WEB_ORIGIN,
} from '@test/support.js';

const DAY = 86_400;
/** Who is on stage, unless a test says otherwise. */
const BILL = ['Asha', 'Ravi', 'Meera', 'Dev'].map((name) => ({ name }));

describe('greetings of performers (e2e)', () => {
  let storage: Awaited<ReturnType<typeof startStorage>>;
  let t: TestApp;
  let organizer: Organizer;
  let venue: VenueResponse;
  let clip: Buffer<ArrayBuffer>;
  /** Somebody with the link and nothing else. */
  let performer: Client;
  let stopping: AbortController;
  let checking: Promise<void> | null = null;

  const startChecker = (more: object = {}, workMs?: number) => {
    stopping = new AbortController();
    const env = { ...testEnv(), ...storage.env, ...more };
    const itsStorage = new MediaStorage(env);
    checking = new VideoChecker(
      env,
      t.app.get<Redis>(VALKEY),
      new FileQueue(t.clock, t.app.get<Db>(DB), t.app.get(TenantDb), itsStorage),
      itsStorage,
    ).run(stopping.signal, workMs);
  };
  const stopChecker = async () => {
    stopping.abort();
    await checking;
    checking = null;
  };

  beforeAll(async () => {
    storage = await startStorage();
    // A part of Valkey of its own, because other tests turn videos off
    t = await createTestApp([], {
      ...storage.env,
      VALKEY_URL: `${inject('valkeyUrl')}/10`,
      RATE_LIMIT_PER_MINUTE: 1_000_000,
    });
    await t.app.get<Redis>(VALKEY).set(VIDEOS_ARE_ON, '1');
    organizer = await createOrganizer(t, 'greeted');
    await approve(organizer);
    venue = (
      await organizer.api('POST', '/v1/venues', { ...smallTheatre, city: 'Pune' })
    ).json<VenueResponse>();
    clip = await makeClip({ size: '320x180' });
    performer = new Client(t.http);
  });
  beforeEach(async () => {
    // Every performer here has the same address
    await t.app.get<Redis>(VALKEY).del('ratelimit:greeting:127.0.0.1');
    // And three videos that another test sent and nobody prepared are in nobody's way
    await ownerQuery(
      "update media_files set status = 'refused', problem = 'failed' where org_id = $1 and status = 'checking'",
      [organizer.orgId],
    );
  });
  afterEach(async () => {
    if (checking) {
      await stopChecker();
    }
  });
  afterAll(async () => {
    await t.app.close();
    await storage.stop();
  });

  const newEvent = async (more: Record<string, unknown> = {}) =>
    (
      await organizer.api('POST', '/v1/events', eventFor(venue, { performers: BILL, ...more }))
    ).json<Json<EventSetup>>();
  const onSale = async (more: Record<string, unknown> = {}) => {
    const event = await newEvent(more);
    expect((await organizer.api('POST', `/v1/events/${event.id}/publish`)).statusCode).toBe(200);
    return event;
  };
  const onStage = async (eventId: string, name = 'Asha') =>
    (await organizer.api('GET', `/v1/events/${eventId}`))
      .json<Json<EventSetup>>()
      .performers.find((one) => one.name === name)!.id;
  const ask = (eventId: string, performerId: unknown, by = organizer) =>
    by.api('POST', `/v1/events/${eventId}/greetings`, { performerId });
  const askFor = async (eventId: string, name = 'Asha') => {
    const answer = await ask(eventId, await onStage(eventId, name));
    expect(answer.statusCode).toBe(201);
    const { link, ...greeting } = answer.json<Json<NewGreeting>>();
    return { ...greeting, token: link.replace(`${WEB_ORIGIN}/greeting/`, '') };
  };
  const list = async (eventId: string) =>
    (await organizer.api('GET', `/v1/events/${eventId}/greetings`)).json<{
      greetings: Json<Greeting>[];
    }>().greetings;
  const change = (id: string, shown: boolean, more: Record<string, unknown> = {}, by = organizer) =>
    by.api('PUT', `/v1/greetings/${id}`, { shown, onAllDates: false, words: null, ...more });
  const open = (token: string) => performer.request('GET', `/v1/greeting-links/${token}`);
  const expectVideo = (token: string, bytes = clip.length) =>
    performer.request('POST', `/v1/greeting-links/${token}/videos`, {
      body: { type: 'video/mp4', bytes },
    });
  const sayItIsSent = (token: string, id: string) =>
    performer.request('POST', `/v1/greeting-links/${token}/videos/${id}/sent`);
  const put = async (
    { url, headers }: Json<NewVideo>['upload'],
    file: Buffer<ArrayBuffer> = clip,
  ) => expect((await fetch(url, { method: 'PUT', headers, body: file })).status).toBe(200);
  const send = async (token: string, file: Buffer<ArrayBuffer> = clip) => {
    const { id, upload } = (await expectVideo(token, file.length)).json<Json<NewVideo>>();
    await put(upload, file);
    expect((await sayItIsSent(token, id)).json()).toEqual({
      id,
      status: 'checking',
      problem: null,
      video: null,
    });
    return id;
  };
  const arrived = (eventId: string, id: string) =>
    eventually(
      async () => (await list(eventId)).find((one) => one.id === id)!,
      ({ state }) => state === 'arrived',
    );
  const greeted = async (eventId: string, name = 'Asha') => {
    const asked = await askFor(eventId, name);
    const fileId = await send(asked.token);
    expect(await arrived(eventId, asked.id)).toMatchObject({ state: 'arrived' });
    return { ...asked, fileId };
  };
  const shownOn = async (eventId: string) =>
    (await performer.request('GET', `/v1/store/${organizer.slug}/events/${eventId}`)).json<
      Json<EventDetails>
    >().greetings;
  const said = ({ statusCode, json }: Awaited<ReturnType<Organizer['api']>>) => [
    statusCode,
    json<{ code?: string }>().code,
  ];
  const statusOf = async (url: string) => (await fetch(url)).status;
  const inQueue = async (fileId: string) =>
    (await ownerQuery('select 1 from video_queue where file_id = $1', [fileId])).length > 0;
  /** Where a file is for everybody, or would be. */
  const publicFilesOf = async (fileId: string) => {
    const [file] = await ownerQuery<{ published_as: string }>(
      'select published_as from media_files where id = $1',
      [fileId],
    );
    return ['video.mp4', 'still.webp'].map(
      (name) => `${storage.env.MEDIA_PUBLIC_URL}/${file!.published_as}/${name}`,
    );
  };

  it('comes through a link without an account, and buyers see it only after the organizer said yes', async () => {
    startChecker();
    const event = await onSale({ name: 'Raga at Dusk' });
    const { id, token, linkExpiresAt, createdAt } = await askFor(event.id);
    expect(Date.parse(linkExpiresAt!) - Date.parse(createdAt)).toBe(7 * DAY * 1_000);
    expect((await open(token)).json<Json<GreetingInvitation>>()).toEqual({
      performer: 'Asha',
      event: {
        name: 'Raga at Dusk',
        startsAt: event.startsAt,
        timezone: 'Asia/Kolkata',
        venue: smallTheatre.name,
      },
      organizer: expect.any(String),
      support: testEnv().SUPPORT_EMAIL,
      expiresAt: linkExpiresAt,
      file: null,
    });

    const fileId = await send(token);
    const { video, ...greeting } = await arrived(event.id, id);
    // The performer knows only an id under which nothing is, before the yes and after it
    const guessed = `${storage.env.MEDIA_PUBLIC_URL}/${fileId}/video.mp4`;
    expect([await statusOf(video!.url), await statusOf(guessed)]).toEqual([200, 404]);
    expect((await sayItIsSent(token, fileId)).json()).toEqual({
      id: fileId,
      status: 'ready',
      problem: null,
      video: null,
    });
    expect(greeting).toMatchObject({
      id,
      performer: 'Asha',
      state: 'arrived',
      linkExpiresAt: null,
      onAllDates: false,
    });
    expect(video).toMatchObject({ width: 320, height: 180, seconds: 2, words: null });
    // Whoever sent it is told that it came, and nothing more
    expect((await open(token)).json<Json<GreetingInvitation>>().file).toEqual({
      status: 'ready',
      problem: null,
    });
    expect(await shownOn(event.id)).toEqual([]);

    expect((await change(id, true, { words: ' See you on Friday. ' })).json()).toMatchObject({
      state: 'shown',
      video: { words: 'See you on Friday.' },
    });
    expect(await shownOn(event.id)).toEqual([
      { id, performer: 'Asha', video: { ...video, words: 'See you on Friday.' } },
    ]);
    expect(await statusOf(guessed)).toBe(404);
    expect((await change(id, false)).json()).toMatchObject({ state: 'arrived' });
    expect(await shownOn(event.id)).toEqual([]);

    const actions = (await organizer.owner.request('GET', '/v1/audit-events?limit=20'))
      .json<Json<AuditLog>>()
      .data.filter(({ target }) => target?.id === id)
      .map(({ action }) => action);
    expect(actions).toEqual([
      'greeting.changed',
      'greeting.changed',
      'greeting.arrived',
      'greeting.asked',
    ]);
  });

  it('takes one video for one link, also when two are sent at the same moment', async () => {
    const event = await newEvent();
    const { id, token } = await askFor(event.id);
    const both = await Promise.all([expectVideo(token), expectVideo(token)]);
    const files = both.map(({ json }) => json<Json<NewVideo>>());
    await Promise.all(files.map(({ upload }) => put(upload)));
    const answers = await Promise.all(files.map((file) => sayItIsSent(token, file.id)));
    // The last address that was asked for is the one that counts
    expect(answers.map(({ statusCode }) => statusCode).toSorted()).toEqual([200, 409]);
    expect(said(answers.find(({ statusCode }) => statusCode === 409)!)).toEqual([
      409,
      'greeting.other_file',
    ]);
    expect(said(await expectVideo(token))).toEqual([409, 'greeting.link_used']);
    // Said again, because the answer was lost
    const kept = files[answers.findIndex(({ statusCode }) => statusCode === 200)]!;
    expect((await sayItIsSent(token, kept.id)).json()).toMatchObject({
      id: kept.id,
      status: 'checking',
    });
    expect((await list(event.id)).map((one) => [one.id, one.state])).toEqual([[id, 'preparing']]);
  });

  it('never prepares a video that its greeting does not name, whatever is asked for at the same moment', async () => {
    const event = await newEvent();
    const { id: greetingId, token } = await askFor(event.id);
    const { id: first, upload } = (await expectVideo(token)).json<Json<NewVideo>>();
    await put(upload);
    const answers = await Promise.all([
      sayItIsSent(token, first),
      expectVideo(token),
      sayItIsSent(token, first),
      expectVideo(token),
    ]);
    expect(
      answers
        .map(({ statusCode }) => statusCode)
        .filter((status) => ![200, 201, 409].includes(status)),
    ).toEqual([]);
    const beside = await ownerQuery(
      "select 1 from media_files f where org_id = $1 and status = 'checking' and created_at >= (select created_at from event_greetings where id = $2) and not exists (select 1 from event_greetings g where g.file_id = f.id)",
      [organizer.orgId, greetingId],
    );
    expect(beside).toEqual([]);

    // Each address counts as a try, also of those that are asked for at once
    const { token: another } = await askFor(event.id, 'Ravi');
    const asked = await Promise.all(Array.from({ length: 11 }, () => expectVideo(another)));
    expect(asked.map(({ statusCode }) => statusCode).toSorted()).toEqual([
      ...Array(10).fill(201),
      422,
    ]);
    expect(
      (
        await ownerQuery<{ tries: number }>(
          'select tries from event_greetings where event_id = $1 order by tries desc',
          [event.id],
        )
      )[0]!.tries,
    ).toBe(10);
  });

  it('is taken on the last try, and after its link ran out on the way', async () => {
    const event = await newEvent();
    const { token } = await askFor(event.id);
    for (let n = 0; n < 9; n += 1) {
      await expectVideo(token);
    }
    const { id, upload } = (await expectVideo(token)).json<Json<NewVideo>>();
    await put(upload);
    t.clock.advance(7 * DAY + 1);
    expect((await sayItIsSent(token, id)).json()).toMatchObject({ id, status: 'checking' });
  });

  it('waits in the storage while three others are being prepared, and is not sent again', async () => {
    const event = await newEvent();
    const names = ['Asha', 'Ravi', 'Meera', 'Dev'];
    const sent = [];
    for (const name of names) {
      const { token } = await askFor(event.id, name);
      const { id, upload } = (await expectVideo(token)).json<Json<NewVideo>>();
      await put(upload);
      sent.push({ token, id });
    }
    const last = sent.pop()!;
    for (const { token, id } of sent) {
      expect((await sayItIsSent(token, id)).statusCode).toBe(200);
    }
    expect(said(await sayItIsSent(last.token, last.id))).toEqual([422, 'media.still_checking']);
    startChecker();
    expect(
      await eventually(
        async () => (await sayItIsSent(last.token, last.id)).statusCode,
        (status) => status === 200,
      ),
    ).toBe(200);
    expect(
      await eventually(
        async () => (await open(last.token)).json<Json<GreetingInvitation>>().file,
        (file) => file?.status === 'ready',
      ),
    ).toEqual({ status: 'ready', problem: null });
  });

  it('uses its link up when nobody could prepare it in time, or one link would keep the worker busy for hours', async () => {
    const event = await newEvent();
    const { id, token } = await askFor(event.id);
    const { ffmpeg, remove } = await heldFfmpeg();
    try {
      const fileId = await send(token);
      startChecker({ FFMPEG_PATH: ffmpeg }, 1_000);
      const { file } = await eventually(
        async () => (await open(token)).json<Json<GreetingInvitation>>(),
        (answer) => answer.file?.status === 'refused',
      );
      expect(file).toEqual({ status: 'refused', problem: 'too_slow' });
      expect(said(await expectVideo(token))).toEqual([409, 'greeting.link_used']);
      // The organizer sees that it came to nothing, and that a new link is needed
      expect((await list(event.id))[0]).toMatchObject({
        id,
        state: 'refused',
        linkExpiresAt: null,
        video: null,
      });
      expect(said(await change(id, true))).toEqual([422, 'media.not_ready']);
      // And finds it there also after the link would have run out
      t.clock.advance(8 * DAY);
      expect((await open(token)).json<Json<GreetingInvitation>>().file).toEqual({
        status: 'refused',
        problem: 'too_slow',
      });
      expect((await sayItIsSent(token, fileId)).json()).toMatchObject({
        status: 'refused',
        problem: 'too_slow',
      });
    } finally {
      await stopChecker();
      await remove();
    }
  });

  it('lets a performer try again after a file that we cannot use, but not for ever', async () => {
    startChecker();
    const event = await newEvent();
    const { id, token } = await askFor(event.id);
    await send(
      token,
      Buffer.from('#EXTM3U\n#EXTINF:1,\nhttp://169.254.169.254/latest/meta-data\n'),
    );
    const { file } = await eventually(
      async () => (await open(token)).json<Json<GreetingInvitation>>(),
      (answer) => answer.file?.status === 'refused',
    );
    expect(file).toEqual({ status: 'refused', problem: 'not_a_video' });
    expect((await list(event.id))[0]).toMatchObject({
      state: 'asked',
      linkExpiresAt: expect.any(String),
      video: null,
    });
    await send(token);
    expect(await arrived(event.id, id)).toMatchObject({ state: 'arrived' });

    const restless = await askFor(event.id, 'Ravi');
    const answers = [];
    for (let n = 0; n < 11; n += 1) {
      answers.push(await expectVideo(restless.token));
    }
    expect(answers.slice(0, 10).every(({ statusCode }) => statusCode === 201)).toBe(true);
    expect(said(answers[10]!)).toEqual([422, 'greeting.too_many_tries']);
  });

  it('is over with its link: after seven days, after it was taken back, and for whoever makes one up', async () => {
    const event = await newEvent();
    const [late, back] = [await askFor(event.id), await askFor(event.id, 'Ravi')];
    const { id: fileOfBack, upload } = (await expectVideo(back.token)).json<Json<NewVideo>>();
    await put(upload);
    expect((await organizer.api('DELETE', `/v1/greetings/${back.id}`)).statusCode).toBe(204);
    for (const answer of [
      await open(back.token),
      await expectVideo(back.token),
      await sayItIsSent(back.token, fileOfBack),
    ]) {
      expect(answer.statusCode).toBe(404);
    }
    expect((await organizer.api('DELETE', `/v1/greetings/${back.id}`)).statusCode).toBe(404);

    // The right length, and the organization of a real one
    const forged = Buffer.concat([
      Buffer.from(late.token, 'base64url').subarray(0, 16),
      Buffer.alloc(32, 7),
    ]).toString('base64url');
    for (const token of [forged, 'short', 'x'.repeat(64), `${late.token}x`]) {
      expect((await open(token)).statusCode).toBe(404);
    }
    expect(
      (
        await ownerQuery<{ token_hash: string }>(
          'select token_hash from event_greetings where id = $1',
          [late.id],
        )
      )[0]!.token_hash,
    ).not.toContain(late.token);

    t.clock.advance(7 * DAY + 1);
    expect(said(await open(late.token))).toEqual([422, 'greeting.link_expired']);
    expect(said(await expectVideo(late.token))).toEqual([422, 'greeting.link_expired']);
  });

  it('is not taken for an event that is over or stopped', async () => {
    const [over, stopped] = [
      await newEvent({ startsAt: new Date(t.clock.now().getTime() + DAY * 1_000).toISOString() }),
      await onSale(),
    ];
    const [forOver, forStopped] = [await askFor(over.id), await askFor(stopped.id)];
    const { id, upload } = (await expectVideo(forStopped.token)).json<Json<NewVideo>>();
    await put(upload);
    await t.app.get(ModerationService).stopSales(stopped.id, 'We ask the venue.');
    expect(said(await open(forStopped.token))).toEqual([422, 'greeting.event_off']);
    // Also not one that was on its way
    expect(said(await sayItIsSent(forStopped.token, id))).toEqual([422, 'greeting.event_off']);
    expect(said(await ask(stopped.id, await onStage(stopped.id)))).toEqual([
      422,
      'greeting.event_off',
    ]);
    // Until this is settled its organizer puts nothing else on sale
    await t.app.get(ModerationService).liftStop(stopped.id);
    expect((await open(forStopped.token)).statusCode).toBe(200);
    t.clock.advance(3 * DAY);
    expect(said(await open(forOver.token))).toEqual([422, 'greeting.event_over']);
    expect(said(await expectVideo(forOver.token))).toEqual([422, 'greeting.event_over']);
    expect(said(await ask(over.id, await onStage(over.id)))).toEqual([422, 'greeting.event_over']);
  });

  it('is the business of its organizer alone, and of whoever may change events', async () => {
    startChecker();
    const event = await newEvent();
    const { id, fileId } = await greeted(event.id);
    const stranger = await createOrganizer(t, 'stranger');
    const guard = await inviteMember(t, organizer, 'gate_staff');
    expect((await stranger.api('GET', `/v1/events/${event.id}/greetings`)).statusCode).toBe(404);
    expect((await ask(event.id, await onStage(event.id), stranger)).statusCode).toBe(404);
    expect((await change(id, true, {}, stranger)).statusCode).toBe(404);
    expect((await stranger.api('DELETE', `/v1/greetings/${id}`)).statusCode).toBe(404);
    expect((await guard.request('GET', `/v1/events/${event.id}/greetings`)).statusCode).toBe(403);
    expect(
      (
        await guard.request('POST', `/v1/events/${event.id}/greetings`, {
          body: { performerId: await onStage(event.id) },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await guard.request('PUT', `/v1/greetings/${id}`, {
          body: { shown: true, onAllDates: false, words: null },
        })
      ).statusCode,
    ).toBe(403);
    expect((await guard.request('DELETE', `/v1/greetings/${id}`)).statusCode).toBe(403);
    // Through somebody else's link nobody touches it either
    const other = await askFor(event.id, 'Ravi');
    expect(said(await sayItIsSent(other.token, fileId))).toEqual([409, 'greeting.other_file']);
  });

  it('says yes only to one that is there', async () => {
    const event = await newEvent();
    const { id } = await askFor(event.id);
    expect(said(await change(id, true))).toEqual([422, 'greeting.not_there']);
    await expectVideo((await askFor(event.id, 'Ravi')).token);
    const [, ravi] = await list(event.id);
    expect(said(await change(ravi!.id, true))).toEqual([422, 'media.not_ready']);
    for (const wrong of [
      {},
      { shown: 'yes', onAllDates: false, words: null },
      { shown: true, onAllDates: false, words: 'x'.repeat(2_001) },
    ]) {
      expect((await organizer.api('PUT', `/v1/greetings/${id}`, wrong)).statusCode).toBe(400);
    }
  });

  it('is asked of a performer of this event, and of nobody else', async () => {
    const sponsored = await newEvent({ sponsors: [{ name: 'Chai Point' }] });
    for (const wrong of ['Asha', '', 7, undefined]) {
      expect((await ask(sponsored.id, wrong)).statusCode).toBe(400);
    }
    const elsewhere = await newEvent();
    for (const wrong of [sponsored.sponsors[0]!.id, await onStage(elsewhere.id), sponsored.id]) {
      expect(said(await ask(sponsored.id, wrong))).toEqual([422, 'greeting.not_on_stage']);
    }
    expect(await list(sponsored.id)).toEqual([]);
  });

  it('has the name that its performer has on the bill, and goes with them when they leave it', async () => {
    startChecker();
    const event = await onSale();
    const setBill = (performers: object[]) =>
      organizer.api('PUT', `/v1/events/${event.id}/people`, { performers, sponsors: [] });
    const [asha, ravi] = [await greeted(event.id), await askFor(event.id, 'Ravi')];
    const { video } = (await change(asha.id, true)).json<Json<Greeting>>();
    // A corrected name, and another order
    expect(
      (await setBill([{ name: 'Ravi' }, { id: asha.performerId, name: 'Asha Rao' }])).statusCode,
    ).toBe(200);
    expect(await shownOn(event.id)).toEqual([{ id: asha.id, performer: 'Asha Rao', video }]);
    expect((await open(ravi.token)).statusCode).toBe(200);

    expect((await setBill([{ name: 'Meera' }])).statusCode).toBe(200);
    expect([await shownOn(event.id), await list(event.id)]).toEqual([[], []]);
    // The link of somebody who has not sent anything yet, too
    expect((await open(ravi.token)).statusCode).toBe(404);
    const removed = (await organizer.owner.request('GET', '/v1/audit-events?limit=20'))
      .json<Json<AuditLog>>()
      .data.filter(
        ({ action, target }) =>
          action === 'greeting.removed' && [asha.id, ravi.id].includes(target!.id!),
      );
    expect(
      removed.map(({ metadata, actor }) => [metadata.performer, actor.type]).toSorted(),
    ).toEqual([
      ['Asha Rao', 'api_key'],
      ['Ravi', 'api_key'],
    ]);
    t.clock.advance(3_660);
    expect(
      await eventually(
        () => statusOf(video!.url),
        (status) => status === 404,
      ),
    ).toBe(404);
  });

  it('goes with its performer also from a draft that is saved without them', async () => {
    const draft = await newEvent();
    const { token } = await askFor(draft.id);
    expect(
      (
        await organizer.api(
          'PUT',
          `/v1/events/${draft.id}`,
          eventFor(venue, { performers: [{ name: 'Ravi' }] }),
        )
      ).statusCode,
    ).toBe(200);
    expect((await open(token)).statusCode).toBe(404);
    expect(await list(draft.id)).toEqual([]);
  });

  it('goes with a draft that is deleted, and so do its link and its file', async () => {
    startChecker();
    const draft = await newEvent();
    const [sent, asked] = [await greeted(draft.id), await askFor(draft.id, 'Ravi')];
    const [{ file_id: fileId } = { file_id: '' }] = await ownerQuery<{ file_id: string }>(
      'select file_id from event_greetings where id = $1',
      [sent.id],
    );
    expect((await organizer.api('DELETE', `/v1/events/${draft.id}`)).statusCode).toBe(204);
    for (const { token } of [sent, asked]) {
      expect((await open(token)).statusCode).toBe(404);
    }
    expect(await ownerQuery('select status from media_files where id = $1', [fileId])).toEqual([
      { status: 'removed' },
    ]);
    expect(await inQueue(fileId)).toBe(true);
    expect(
      await ownerQuery(
        "select 1 from audit_events where action = 'greeting.removed' and target_id = any($1)",
        [[sent.id, asked.id]],
      ),
    ).toHaveLength(2);
  });

  it('is never left over when its performer leaves at the moment it is asked for', async () => {
    const event = await newEvent();
    const [asha, ravi] = [await onStage(event.id), await onStage(event.id, 'Ravi')];
    const leaving = organizer.api('PUT', `/v1/events/${event.id}/people`, {
      performers: [{ id: ravi, name: 'Ravi' }],
      sponsors: [],
    });
    const answers = await Promise.all([
      ask(event.id, asha),
      ask(event.id, asha),
      ask(event.id, asha),
    ]);
    expect((await leaving).statusCode).toBe(200);
    expect(
      answers.filter(
        (answer) => answer.statusCode !== 201 && said(answer)[1] !== 'greeting.not_on_stage',
      ),
    ).toEqual([]);
    expect(
      await ownerQuery('select 1 from event_greetings where event_id = $1', [event.id]),
    ).toEqual([]);
    // Whatever was asked for is also written down as removed
    const { asked, removed } = (
      await ownerQuery<{ asked: number; removed: number }>(
        "select count(*) filter (where action = 'greeting.asked')::int asked, count(*) filter (where action = 'greeting.removed')::int removed from audit_events where org_id = $1 and target_id = any($2)",
        [
          organizer.orgId,
          answers.flatMap((answer) =>
            answer.statusCode === 201 ? [answer.json<{ id: string }>().id] : [],
          ),
        ],
      )
    )[0]!;
    expect(removed).toBe(asked);
  });

  it('does not stand in the way of a new bill when somebody deletes it at that moment', async () => {
    const event = await newEvent();
    const asked = [];
    for (let n = 0; n < 6; n += 1) {
      asked.push((await askFor(event.id)).id);
    }
    const [saved, ...deleted] = await Promise.all([
      organizer.api('PUT', `/v1/events/${event.id}/people`, {
        performers: [{ name: 'Ravi' }],
        sponsors: [],
      }),
      ...asked.map((id) => organizer.api('DELETE', `/v1/greetings/${id}`)),
    ]);
    expect(saved.statusCode).toBe(200);
    expect(deleted.filter(({ statusCode }) => ![204, 404].includes(statusCode))).toEqual([]);
    // Each of them once, whoever came first
    expect(
      await ownerQuery(
        "select target_id from audit_events where action = 'greeting.removed' and target_id = any($1) order by target_id",
        [asked],
      ),
    ).toEqual(asked.toSorted().map((id) => ({ target_id: id })));
  });

  it('stays as it is once the event is cancelled, except that it can be deleted', async () => {
    startChecker();
    const event = await onSale();
    const [asha, ravi] = [await greeted(event.id), await askFor(event.id, 'Ravi')];
    const { id: late, upload } = (await expectVideo(ravi.token)).json<Json<NewVideo>>();
    await put(upload);
    // Only a person can, and no key
    expect(
      (await organizer.owner.request('POST', `/v1/events/${event.id}/cancel`)).statusCode,
    ).toBe(202);
    for (const answer of [
      await open(ravi.token),
      await expectVideo(ravi.token),
      await sayItIsSent(ravi.token, late),
      await ask(event.id, asha.performerId),
    ]) {
      expect(said(answer)).toEqual([422, 'greeting.event_off']);
    }
    expect(said(await change(asha.id, true))).toEqual([409, 'event.cancelled']);
    expect(
      said(
        await organizer.api('PUT', `/v1/events/${event.id}/video`, { videoId: null, words: null }),
      ),
    ).toEqual([409, 'event.cancelled']);
    // Whoever sent it may ask for that at any time
    expect((await organizer.api('DELETE', `/v1/greetings/${asha.id}`)).statusCode).toBe(204);
    expect((await list(event.id)).map(({ id }) => id)).toEqual([ravi.id]);
  });

  it('never comes to stand under another name when a series gets one bill again', async () => {
    startChecker();
    const start = t.clock.now().getTime() + 30 * DAY * 1_000;
    const day = (n: number) => new Date(start + n * DAY * 1_000).toISOString();
    const first = await newEvent({ startsAt: day(0), moreDates: [{ startsAt: day(1) }] });
    const dates = (await organizer.api('GET', `/v1/events/${first.id}/dates`))
      .json<Json<ShowDates>>()
      .shows.map((show) => show.id);
    for (const id of dates) {
      expect((await organizer.api('POST', `/v1/events/${id}/publish`)).statusCode).toBe(200);
    }
    const other = dates.find((id) => id !== first.id)!;
    const saveBill = async (path: string, performers: object[]) =>
      expect(
        (await organizer.api('PUT', `/v1/events/${path}`, { performers, sponsors: [] })).statusCode,
      ).toBe(200);
    const [asha, ravi, dev] = [
      await onStage(first.id),
      await onStage(first.id, 'Ravi'),
      await onStage(first.id, 'Dev'),
    ];

    // On the other date alone, somebody else stands where Asha stood
    await saveBill(`${other}/people`, [
      { id: asha, name: 'Zoya' },
      { id: ravi, name: 'Ravi' },
      { id: dev, name: 'Dev' },
    ]);
    const [zoyas, ravis] = [await greeted(other, 'Zoya'), await greeted(other, 'Ravi')];
    const devs = await askFor(other, 'Dev');
    for (const { id } of [zoyas, ravis]) {
      expect((await change(id, true, { onAllDates: true })).statusCode).toBe(200);
    }

    // One bill for both dates, on which only Ravi's name is corrected
    await saveBill(`${first.id}/people?dates=coming`, [
      { id: asha, name: 'Asha' },
      { id: ravi, name: 'Ravi Rao' },
      { id: dev, name: 'DEV' },
    ]);
    for (const id of dates) {
      expect((await shownOn(id)).map((one) => [one.id, one.performer])).toEqual([
        [ravis.id, 'Ravi Rao'],
      ]);
    }
    expect((await list(other)).map(({ id }) => id).toSorted()).toEqual(
      [ravis.id, devs.id].toSorted(),
    );
    expect((await open(devs.token)).statusCode).toBe(200);
  });

  it('is asked for with a link that is kept nowhere, also when the request has an Idempotency-Key as our SDK sends it', async () => {
    const event = await newEvent();
    const answer = await organizer.api(
      'POST',
      `/v1/events/${event.id}/greetings`,
      { performerId: await onStage(event.id) },
      { 'idempotency-key': `greeting-${event.id}` },
    );
    expect(answer.json<Json<NewGreeting>>().link).toContain('/greeting/');
    expect(
      await ownerQuery(
        'select key from idempotency_keys where org_id = $1 and response_body::text like $2',
        [organizer.orgId, '%/greeting/%'],
      ),
    ).toEqual([]);
  });

  it('can be shown on every date of a series, and is deleted with its files', async () => {
    startChecker();
    const start = t.clock.now().getTime() + 30 * DAY * 1_000;
    const day = (n: number) => new Date(start + n * DAY * 1_000).toISOString();
    const first = await newEvent({ startsAt: day(0), moreDates: [{ startsAt: day(1) }] });
    const dates = (await organizer.api('GET', `/v1/events/${first.id}/dates`))
      .json<Json<ShowDates>>()
      .shows.map((show) => show.id);
    for (const id of dates) {
      expect((await organizer.api('POST', `/v1/events/${id}/publish`)).statusCode).toBe(200);
    }
    const other = dates.find((id) => id !== first.id)!;
    const { id } = await greeted(first.id);
    await change(id, true);
    expect([(await shownOn(first.id)).length, (await shownOn(other)).length]).toEqual([1, 0]);
    expect(await list(other)).toEqual([]);
    const { video } = (await change(id, true, { onAllDates: true })).json<Json<Greeting>>();
    expect([(await shownOn(first.id)).length, (await shownOn(other)).length]).toEqual([1, 1]);

    // Only a date that names its performer shows it
    const setBill = (names: string[]) =>
      organizer.api('PUT', `/v1/events/${other}/people`, {
        performers: names.map((name) => ({ name })),
        sponsors: [],
      });
    expect((await setBill(['Ravi'])).statusCode).toBe(200);
    expect([(await shownOn(first.id)).length, await shownOn(other), await list(other)]).toEqual([
      1,
      [],
      [],
    ]);
    expect((await setBill(['ASHA', 'Ravi'])).statusCode).toBe(200);
    expect((await shownOn(other)).length).toBe(1);

    // Used, however old it is, and also one that nobody has looked at yet
    const unlooked = await greeted(other, 'Ravi');
    const { video: waiting } = (await list(other)).find((one) => one.id === unlooked.id)!;
    t.clock.advance(2 * DAY);
    const fileOf = async (greetingId: string) =>
      (
        await ownerQuery<{ file_id: string }>('select file_id from event_greetings where id = $1', [
          greetingId,
        ])
      )[0]!.file_id;
    for (const fileId of [await fileOf(id), unlooked.fileId]) {
      expect(await eventually(async () => !(await inQueue(fileId)))).toBe(true);
    }
    expect(
      await Promise.all(
        [video!.url, video!.stillUrl, waiting!.url, waiting!.stillUrl].map(statusOf),
      ),
    ).toEqual([200, 200, 200, 200]);
    expect((await organizer.api('DELETE', `/v1/greetings/${id}`)).statusCode).toBe(204);
    expect(await shownOn(other)).toEqual([]);
    t.clock.advance(3_660);
    expect(
      await eventually(
        async () => [await statusOf(video!.url), await statusOf(video!.stillUrl)],
        ([url, still]) => url === 404 && still === 404,
      ),
    ).toEqual([404, 404]);
  });

  it("is gone after an hour when it is deleted while it is being prepared, and takes nobody's turn until then", async () => {
    const event = await newEvent();
    const { id, token } = await askFor(event.id);
    const fileId = await send(token);
    const files = await publicFilesOf(fileId);
    const { ffmpeg, letGo, remove } = await heldFfmpeg();
    try {
      startChecker({ FFMPEG_PATH: ffmpeg });
      await eventually(
        async () =>
          (await ownerQuery('select 1 from video_queue where file_id = $1 and tries > 0', [fileId]))
            .length > 0,
      );
      expect((await organizer.api('DELETE', `/v1/greetings/${id}`)).statusCode).toBe(204);
      expect((await organizer.api('GET', `/v1/videos/${fileId}`)).statusCode).toBe(404);
      expect(
        await ownerQuery("select 1 from media_files where id = $1 and status = 'checking'", [
          fileId,
        ]),
      ).toEqual([]);
      // The worker does not know it yet, and finishes what it has in hand
      await letGo();
      expect(
        await eventually(
          () => statusOf(files[0]!),
          (status) => status === 200,
        ),
      ).toBe(200);
      t.clock.advance(3_660);
      expect(
        await eventually(
          () => Promise.all(files.map(statusOf)),
          (each) => each.every((status) => status === 404),
        ),
      ).toEqual([404, 404]);
      expect(
        await eventually(
          async () =>
            (await ownerQuery('select 1 from media_files where id = $1', [fileId])).length === 0,
        ),
      ).toBe(true);
    } finally {
      await stopChecker();
      await remove();
    }
  });

  it('is what its performer sent it for: no event takes it as its own video, and what is taken down is gone wherever it stood', async () => {
    startChecker();
    const [asked, other] = [await onSale(), await onSale()];
    const setVideo = (eventId: string, videoId: string | null) =>
      organizer.api('PUT', `/v1/events/${eventId}/video`, { videoId, words: null });
    const videoOn = async (eventId: string) =>
      (await performer.request('GET', `/v1/store/${organizer.slug}/events/${eventId}`)).json<
        Json<EventDetails>
      >().video;
    const greeting = await greeted(asked.id);
    await change(greeting.id, true);
    expect(said(await setVideo(other.id, greeting.fileId))).toEqual([422, 'media.is_greeting']);
    expect(
      said(
        await organizer.api('POST', '/v1/events', eventFor(venue, { videoId: greeting.fileId })),
      ),
    ).toEqual([422, 'media.is_greeting']);
    // Nor does it stand next to a name: that takes pictures only
    expect(
      (
        await organizer.api('PUT', `/v1/events/${other.id}/people`, {
          performers: [{ name: 'Ravi', pictureId: greeting.fileId }],
          sponsors: [],
        })
      ).statusCode,
    ).toBe(404);

    // Should one ever stand in both places, either command takes it off both
    const force = (fileId: string) =>
      ownerQuery('update events set video_id = $1 where id = $2', [fileId, other.id]);
    await force(greeting.fileId);
    const { url } = (await videoOn(other.id))!;
    await t.app.get(GreetingsService).takeDown(asked.id, greeting.id);
    expect([await videoOn(other.id), await shownOn(asked.id)]).toEqual([null, []]);
    const second = await greeted(asked.id, 'Ravi');
    await change(second.id, true);
    await force(second.fileId);
    await t.app.get(ModerationService).takeDownVideo(other.id);
    expect([await videoOn(other.id), await shownOn(asked.id)]).toEqual([null, []]);
    t.clock.advance(3_660);
    expect(
      await eventually(
        () => statusOf(url),
        (status) => status === 404,
      ),
    ).toBe(404);
    // Ravi's greeting still names the second one. So its row stays, and the worker leaves it alone
    expect(
      await eventually(
        () => inQueue(second.fileId),
        (is) => !is,
      ),
    ).toBe(false);
    expect(
      await ownerQuery('select status from media_files where id = $1', [second.fileId]),
    ).toEqual([{ status: 'removed' }]);
  });

  it('cannot be put on an event after its organizer let go of it', async () => {
    startChecker();
    const event = await newEvent();
    const { id, fileId } = await greeted(event.id);
    expect((await organizer.api('DELETE', `/v1/greetings/${id}`)).statusCode).toBe(204);
    expect(
      (await organizer.api('PUT', `/v1/events/${event.id}/video`, { videoId: fileId, words: null }))
        .statusCode,
    ).toBe(404);
  });

  it('goes at once when Kataar takes it down', async () => {
    startChecker();
    const event = await onSale();
    const { id } = await greeted(event.id);
    const { video } = (await change(id, true)).json<Json<Greeting>>();
    const others = await onSale();
    // The event that was named has to have it, or a typing mistake takes down something else
    await expect(t.app.get(GreetingsService).takeDown(others.id, id)).rejects.toThrow(
      'This event has no such greeting',
    );
    await t.app.get(GreetingsService).takeDown(event.id, id);
    expect(await shownOn(event.id)).toEqual([]);
    t.clock.advance(3_660);
    expect(
      await eventually(
        () => statusOf(video!.url),
        (status) => status === 404,
      ),
    ).toBe(404);
  });

  it('has limits: twenty for an event, and twenty an hour from one address', async () => {
    const event = await newEvent();
    await ownerQuery(
      'insert into event_greetings (org_id, event_id, person_id, token_hash, link_expires_at, created_at) select $1, $2, $3, gen_random_uuid()::text, now(), now() from generate_series(1, 19)',
      [organizer.orgId, event.id, await onStage(event.id)],
    );
    const ravi = await onStage(event.id, 'Ravi');
    const answers = await Promise.all([1, 2, 3].map(() => ask(event.id, ravi)));
    expect(answers.map(({ statusCode }) => statusCode).toSorted()).toEqual([201, 422, 422]);
    expect(answers.map((answer) => said(answer)[1])).toContain('greeting.too_many');

    // Whoever has no link takes nothing away from a performer who sits behind the same address
    for (let n = 0; n < 25; n += 1) {
      expect((await expectVideo('x'.repeat(64), 1)).statusCode).toBe(404);
    }
    const band = await newEvent();
    const [first, second, third] = [
      await askFor(band.id),
      await askFor(band.id, 'Ravi'),
      await askFor(band.id, 'Meera'),
    ];
    for (const { token } of [first, second]) {
      for (let n = 0; n < 10; n += 1) {
        expect((await expectVideo(token)).statusCode).toBe(201);
      }
    }
    expect(said(await expectVideo(third.token))).toEqual([429, 'rate_limited']);
    // An hour, and not the minute that is counted everywhere else
    expect(await t.app.get<Redis>(VALKEY).ttl('ratelimit:greeting:127.0.0.1')).toBeGreaterThan(
      3000,
    );
  });

  it('is turned away before anybody films one where videos are switched off', async () => {
    const event = await newEvent();
    const { token } = await askFor(event.id);
    const valkey = t.app.get<Redis>(VALKEY);
    await valkey.del(VIDEOS_ARE_ON);
    try {
      expect(said(await ask(event.id, await onStage(event.id)))).toEqual([503, 'media.videos_off']);
      expect(said(await expectVideo(token))).toEqual([503, 'media.videos_off']);
      expect((await open(token)).statusCode).toBe(200);
    } finally {
      await valkey.set(VIDEOS_ARE_ON, '1');
    }
  });
});
