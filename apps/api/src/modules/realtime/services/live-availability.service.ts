import { setImmediate as nextTurn, setTimeout as sleep } from 'node:timers/promises';
import { type BeforeApplicationShutdown, Inject, Injectable, Logger } from '@nestjs/common';
import { sumBy } from 'es-toolkit';
import type { Redis } from 'ioredis';
import type { LiveMessages } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { describeError } from '@/common/errors/describe-error.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { LiveSeats } from '@/modules/inventory/services/live-seats.js';
import { deltaBetween, packSeats } from '@/modules/realtime/domain/availability-delta.js';
import type { Channel, ViewerStream } from '@/modules/realtime/types/services.js';

/** Half the one-second promise: a change waits for the next tick, then has to be written to every viewer. */
const TICK_MS = 500;
/** How often one process, for all of them, re-reads the seats from Postgres and takes back expired holds. */
const REBUILD_MS = 5_000;
const HEARTBEAT_TICKS = 30;
/** Viewers written to before other requests get a turn. */
const WRITES_PER_TURN = 500;
/** A viewer this far behind is dropped; it reconnects and starts from a snapshot. */
const MAX_BUFFERED_BYTES = 256 * 1024;
/** How often a new viewer's event is read again while another process is reading it from Postgres. */
const PREPARE_ATTEMPTS = 20;
const PREPARE_PAUSE_MS = 100;

/**
 * Streams what is free to everyone looking at an event. Each process compares the shared copy in Valkey with what it
 * last sent and sends the difference, so there are no messages between processes to lose, and the cost of an event
 * does not grow with how many processes sell it.
 */
@Injectable()
export class LiveAvailability implements BeforeApplicationShutdown {
  private readonly logger = new Logger('LiveAvailability');
  private readonly channels = new Map<string, Channel>();
  private stopping = false;

  constructor(
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly inventory: InventoryService,
    private readonly holds: HoldsService,
    private readonly liveSeats: LiveSeats,
  ) {}

  get viewerCount(): number {
    return sumBy([...this.channels.values()], ({ viewers }) => viewers.size);
  }

  /** Waits until this event's availability is known here. Throws if it cannot be read. */
  async prepare(orgId: string, eventId: string): Promise<void> {
    const channel = this.channels.get(eventId) ?? this.openChannel(orgId, eventId);
    for (let attempt = 0; attempt < PREPARE_ATTEMPTS; attempt++) {
      if (channel.state !== null || this.stopping) {
        break;
      }
      await (channel.tickInProgress ?? this.tick(channel));
      if (channel.state === null) {
        await sleep(PREPARE_PAUSE_MS);
      }
    }
    if (channel.state === null) {
      this.closeIfUnwatched(channel);
      throw new Error(`Availability of event ${eventId} could not be read`);
    }
  }

  /** Sends the snapshot, then every change until `leave`. Call right after `prepare`. */
  join(orgId: string, eventId: string, viewer: ViewerStream): () => void {
    const channel = this.channels.get(eventId) ?? this.openChannel(orgId, eventId);
    const { state } = channel;
    if (state) {
      viewer.write(
        messageOf('snapshot', {
          seats: Buffer.from(state.seats).toString('base64'),
          places: state.places,
          fullBatches: state.fullBatches,
        }),
      );
    }
    channel.viewers.add(viewer);
    return () => {
      channel.viewers.delete(viewer);
      this.closeIfUnwatched(channel);
    };
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.stopping = true;
    const channels = [...this.channels.values()];
    this.channels.clear();
    for (const channel of channels) {
      clearInterval(channel.timer);
      for (const viewer of channel.viewers) {
        viewer.end();
      }
    }
    await Promise.all(channels.map((channel) => channel.tickInProgress));
  }

  private openChannel(orgId: string, eventId: string): Channel {
    const channel: Channel = {
      orgId,
      eventId,
      viewers: new Set(),
      state: null,
      timer: setInterval(() => {
        if (channel.tickInProgress) {
          return;
        }
        if (channel.viewers.size === 0) {
          this.closeIfUnwatched(channel);
        } else {
          void this.tick(channel);
        }
      }, TICK_MS),
      ticks: 0,
      tickInProgress: null,
    };
    this.channels.set(eventId, channel);
    return channel;
  }

  private closeIfUnwatched(channel: Channel): void {
    if (channel.viewers.size > 0 || this.channels.get(channel.eventId) !== channel) {
      return;
    }
    clearInterval(channel.timer);
    this.channels.delete(channel.eventId);
  }

  /** Never rejects: viewers keep the last state through an outage, and the next tick tries again. */
  private tick(channel: Channel): Promise<void> {
    channel.tickInProgress = this.refresh(channel)
      .catch((error: unknown) =>
        this.logger.warn(`Availability not refreshed: ${describeError(error)}`),
      )
      .finally(() => {
        channel.tickInProgress = null;
      });
    return channel.tickInProgress;
  }

  private async refresh(channel: Channel): Promise<void> {
    const { orgId, eventId } = channel;
    await this.rebuildIfDue(orgId, eventId);
    const [seats, remaining] = await Promise.all([
      this.liveSeats.read(eventId),
      this.inventory.loadRemainingPlaces(orgId, eventId),
    ]);

    channel.ticks += 1;
    if (channel.ticks % HEARTBEAT_TICKS === 0) {
      await this.send(channel, Buffer.from(': still here\n\n'));
    }
    if (!seats) {
      return;
    }
    const before = channel.state;
    channel.state = { seats, ...remaining };
    const delta = before && deltaBetween(before, channel.state);
    if (delta) {
      await this.send(channel, messageOf('delta', delta));
    }
  }

  /** Whoever gets the key does it for every process; it expires when the next one is due. */
  private async rebuildIfDue(orgId: string, eventId: string): Promise<void> {
    const isOurs = await this.valkey.set(`live:{${eventId}}:rebuild`, '1', 'PX', REBUILD_MS, 'NX');
    if (!isOurs) {
      return;
    }
    await this.liveSeats.rebuild(eventId, async () =>
      packSeats(await this.inventory.loadFreeSeats(orgId, eventId)),
    );
    await this.holds.reclaimAllExpiredHolds(orgId, eventId);
  }

  private async send(channel: Channel, chunk: Buffer): Promise<void> {
    let written = 0;
    // Someone joining meanwhile gets this change twice, in their snapshot and here, which is harmless.
    for (const viewer of channel.viewers) {
      if (viewer.writableLength > MAX_BUFFERED_BYTES) {
        viewer.destroy();
      } else {
        viewer.write(chunk);
      }
      written += 1;
      if (written % WRITES_PER_TURN === 0) {
        await nextTurn();
      }
    }
  }
}

const messageOf = <Name extends keyof LiveMessages>(event: Name, data: LiveMessages[Name]) =>
  Buffer.from(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
