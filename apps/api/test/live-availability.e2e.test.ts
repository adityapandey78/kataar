import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyDelta,
  type AvailabilityDelta,
  type AvailabilityState,
  isFreeAt,
  type LiveMessages,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { LiveSeats } from '@/modules/inventory/services/live-seats.js';
import { packSeats } from '@/modules/realtime/domain/availability-delta.js';
import { eventually, HOLD_TTL_SECONDS } from '@test/checkout-driver.js';
import {
  type PublishedEvent,
  publishedEvent,
  placedTheatre,
  smallTheatre,
} from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  type Organizer,
  type TestApp,
  WEB_ORIGIN,
} from '@test/support.js';

/** An open seat map: applies every message the server streams, as the storefront does. */
class Viewer {
  state: AvailabilityState | null = null;
  readonly deltas: AvailabilityDelta[] = [];
  private readonly abort = new AbortController();
  private constructor(readonly response: Response) {}

  static async open(url: string): Promise<Viewer> {
    const abort = new AbortController();
    const viewer = new Viewer(
      await fetch(url, { signal: abort.signal, headers: { origin: WEB_ORIGIN } }),
    );
    viewer.abort.signal.addEventListener('abort', () => abort.abort());
    void viewer.read().catch(() => undefined);
    return viewer;
  }

  close = () => this.abort.abort();
  free = (index: number) => this.state !== null && isFreeAt(this.state.seats, index);

  private async read(): Promise<void> {
    let pending = '';
    const decoder = new TextDecoder();
    for await (const chunk of this.response.body ?? []) {
      pending += decoder.decode(chunk, { stream: true });
      const messages = pending.split('\n\n');
      pending = messages.pop() ?? '';
      for (const message of messages) {
        this.receive(message);
      }
    }
  }

  private receive(message: string): void {
    const data = message.match(/^data: (.*)$/m)?.[1];
    if (!data) {
      return;
    }
    const body: unknown = JSON.parse(data);
    switch (message.match(/^event: (.*)$/m)?.[1]) {
      case 'snapshot': {
        const snapshot = body as LiveMessages['snapshot'];
        this.state = {
          seats: Buffer.from(snapshot.seats, 'base64'),
          places: snapshot.places,
          fullBatches: snapshot.fullBatches,
        };
        return;
      }
      case 'delta': {
        const delta = body as AvailabilityDelta;
        this.deltas.push(delta);
        if (this.state) {
          this.state = applyDelta(this.state, delta);
        }
      }
    }
  }
}

const sections = (onSale: PublishedEvent) => onSale.venue.sections.map((section) => section.id);

describe('live availability (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  let baseUrl: string;
  const viewers: Viewer[] = [];

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'live');
    await t.app.listen(0, '127.0.0.1');
    baseUrl = `http://127.0.0.1:${(t.http.server.address() as AddressInfo).port}/v1/store/${organizer.slug}/events`;
  });

  afterAll(async () => {
    for (const viewer of viewers) {
      viewer.close();
    }
    await t.app.close();
  });

  const watch = async (onSale: PublishedEvent) => {
    const viewer = await Viewer.open(`${baseUrl}/${onSale.event.id}/live`);
    viewers.push(viewer);
    await eventually(() => viewer.state !== null);
    return viewer;
  };
  const seatIdsOf = async (onSale: PublishedEvent) =>
    (await (
      await fetch(`${baseUrl}/${onSale.event.id}/sections/${sections(onSale)[0]}/seats`)
    ).json()) as { firstIndex: number; seatIds: string[] };
  const hold = async (onSale: PublishedEvent, body: object) =>
    (await organizer.api('POST', `/v1/events/${onSale.event.id}/holds`, body)).json<{
      id: string;
    }>();

  it('describes the seat map compactly, in seat index order, for anyone to cache', async () => {
    const onSale = await publishedEvent(organizer.api, smallTheatre);
    const res = await fetch(`${baseUrl}/${onSale.event.id}/seatmap`);

    expect(res.headers.get('cache-control')).toMatch(/^public, max-age=\d+/);
    expect(await res.json()).toEqual({
      seatCount: 10,
      stage: null,
      sections: [
        {
          id: sections(onSale)[0],
          placement: null,
          rows: [
            { label: 'A', firstIndex: 0, seats: 5 },
            { label: 'B', firstIndex: 5, seats: 5 },
          ],
        },
        { id: sections(onSale)[1], placement: null, rows: [] },
      ],
    });
    const { firstIndex, seatIds } = await seatIdsOf(onSale);
    expect([firstIndex, seatIds.length]).toEqual([0, 10]);
  });

  it('says where the stage and every section are, when the organizer placed them', async () => {
    const onSale = await publishedEvent(organizer.api, placedTheatre);
    const map = await (await fetch(`${baseUrl}/${onSale.event.id}/seatmap`)).json();
    expect(map).toMatchObject({
      stage: placedTheatre.stage,
      sections: placedTheatre.sections.map(({ placement }) => ({ placement })),
    });
  });

  it('starts with a snapshot, then shows a seat taken and freed within a second', async () => {
    const onSale = await publishedEvent(organizer.api, smallTheatre);
    const viewer = await watch(onSale);
    expect(viewer.response.headers.get('content-type')).toBe('text/event-stream');
    expect(viewer.response.headers.get('access-control-allow-origin')).toBe(WEB_ORIGIN);
    expect(viewer.state).toEqual({
      seats: packSeats('1111111111'),
      places: { [sections(onSale)[1] ?? '']: 300 },
      fullBatches: [],
    });

    const { seatIds } = await seatIdsOf(onSale);
    const placedAt = Date.now();
    const { id } = await hold(onSale, { seatIds: [seatIds[3], seatIds[7]] });
    await eventually(() => !viewer.free(3) && !viewer.free(7));
    expect(Date.now() - placedAt).toBeLessThan(1000);
    expect(viewer.deltas).toEqual([{ taken: [3, 7], freed: [], places: {} }]);

    await organizer.api('DELETE', `/v1/holds/${id}`);
    await eventually(() => viewer.free(3));
    expect(viewer.state?.seats).toEqual(new Uint8Array(packSeats('1111111111')));
  });

  it('says when a batch has no ticket left, and when it has some again', async () => {
    const { venue } = await publishedEvent(organizer.api);
    const batches = [
      { name: 'First', priceMinor: 100, quantity: 2 },
      { name: 'Rest', priceMinor: 200 },
    ];
    const ticketTypes = [
      {
        name: 'All',
        priceMinor: 200,
        currency: 'INR',
        sectionIds: venue.sections.map(({ id }) => id),
        batches,
      },
    ];
    const event = (
      await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'Two first',
        startsAt: '2030-01-15T14:30:00.000Z',
        ticketTypes,
      })
    ).json<PublishedEvent['event']>();
    await organizer.api('POST', `/v1/events/${event.id}/publish`);
    const onSale = { venue, event };
    const viewer = await watch(onSale);
    const [first] = (
      (await (await fetch(`${baseUrl}/${event.id}`)).json()) as { batches: { id: string }[] }
    ).batches;

    const { id } = await hold(onSale, {
      generalAdmission: [{ sectionId: sections(onSale)[1], quantity: 2 }],
    });
    await eventually(() => viewer.state?.fullBatches.length === 1);
    expect(viewer.state?.fullBatches).toEqual([first!.id]);
    await organizer.api('DELETE', `/v1/holds/${id}`);
    await eventually(() => viewer.state?.fullBatches.length === 0);
    expect(viewer.deltas.filter(({ fullBatches }) => fullBatches)).toHaveLength(2);
  });

  it('keeps standing counts current', async () => {
    const onSale = await publishedEvent(organizer.api, smallTheatre);
    const viewer = await watch(onSale);
    const floor = sections(onSale)[1] ?? '';
    await hold(onSale, { generalAdmission: [{ sectionId: floor, quantity: 4 }] });

    expect(
      await eventually(
        () => viewer.state?.places[floor],
        (left) => left === 296,
      ),
    ).toBe(296);
  });

  it('puts seats and places back when their hold runs out, with nobody asking for them', async () => {
    const onSale = await publishedEvent(organizer.api, smallTheatre);
    const { seatIds } = await seatIdsOf(onSale);
    const floor = sections(onSale)[1] ?? '';
    await hold(onSale, {
      seatIds: [seatIds[0]],
      generalAdmission: [{ sectionId: floor, quantity: 2 }],
    });
    const viewer = await watch(onSale);
    expect([viewer.free(0), viewer.state?.places[floor]]).toEqual([false, 298]);

    t.clock.advance(HOLD_TTL_SECONDS + 1);
    await eventually(() => viewer.free(0) && viewer.state?.places[floor] === 300);
    expect([viewer.free(0), viewer.state?.places[floor]]).toEqual([true, 300]);
  });

  it('corrects itself after Valkey loses everything', async () => {
    const onSale = await publishedEvent(organizer.api, smallTheatre);
    const viewer = await watch(onSale);
    const valkey = t.app.get<Redis>(VALKEY);
    await valkey.del(`live:{${onSale.event.id}}:seats`);
    const { seatIds } = await seatIdsOf(onSale);
    await hold(onSale, { seatIds: [seatIds[2]] });

    expect(await eventually(() => !viewer.free(2))).toBe(true);
    expect(viewer.free(1)).toBe(true);
  });

  it('does not lose a change made while the copy is being rebuilt', async () => {
    const live = t.app.get(LiveSeats);
    const eventId = randomUUID();
    await live.rebuild(eventId, async () => {
      live.mark(eventId, [1], 'taken');
      await t.app.get<Redis>(VALKEY).ping(); // the mark, sent first on this connection, has been applied
      return packSeats('1111');
    });

    expect(await live.read(eventId)).toEqual(packSeats('1011'));
  });

  it('refuses drafts, unknown events and other stores', async () => {
    const other = await createOrganizer(t, 'elsewhere');
    const onSale = await publishedEvent(organizer.api, smallTheatre);
    for (const path of ['live', 'seatmap', `sections/${sections(onSale)[0]}/seats`]) {
      expect((await fetch(`${baseUrl}/${randomUUID()}/${path}`)).status).toBe(404);
      expect(
        (await fetch(`${baseUrl.replace(organizer.slug, other.slug)}/${onSale.event.id}/${path}`))
          .status,
      ).toBe(404);
    }
  });
});
