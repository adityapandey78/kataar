import { Inject, Injectable, Logger, NotFoundException, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { noteKey, type RoomEvent, roomKeys, type RoomPass, ROOMS_KEY, signNote } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { Buyer } from '@/common/types/principal.js';
import { ENV, type Env } from '@/config/env.js';
import { assertEventOnSale, assertNotStarted } from '@/modules/inventory/domain/hold-lifecycle.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';

const REPORT_MS = 2_000;
/** For a room that opens later than this, or is closed: nothing in it changes that the gate has to know at once. */
const IDLE_REPORT_MS = 60_000;
/** How long after a report is due the gate stops calling people. */
const GRACE_MS = 8_000;
/** How long a buyer has to join with a pass. */
const PASS_MS = 10 * 60 * 1000;

/**
 * The API's side of the waiting rooms (the gate has the other): says who may join, and keeps the gate informed about
 * the event. The crowd itself only ever asks the gate.
 */
@Injectable()
export class RoomsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Rooms');
  private readonly key;
  private timer: NodeJS.Timeout | null = null;
  /** By organization. */
  private readonly reporting = new Map<string, Promise<void>>();
  private readonly opening = new Map<string, Promise<RoomEvent>>();

  constructor(
    @Inject(ENV) env: Env,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly inventory: InventoryService,
    private readonly holds: HoldsService,
  ) {
    this.key = noteKey(env.GATE_SECRET);
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.reportAll().catch((error: unknown) => this.logger.warn(`Waiting rooms not reported: ${describeError(error)}`));
    }, REPORT_MS).unref();
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await Promise.all(this.reporting.values());
  }

  /** Proves to the gate who the buyer is. The first one to ask opens the room. */
  async pass({ orgId, userId }: Buyer, eventId: string): Promise<RoomPass> {
    const event = (await this.known(orgId, eventId)) ?? (await this.open(orgId, eventId));
    const now = this.clock.now();
    assertEventOnSale(event.status);
    assertNotStarted(new Date(event.startsAt), now);
    return { pass: await signNote(await this.key, { purpose: 'pass', eventId, buyerId: userId, number: null, until: now.getTime() + PASS_MS }) };
  }

  /** Tells the gate about every room. Of all processes, whoever comes to a room first does it. */
  async reportAll(): Promise<void> {
    const rooms = Object.entries(await this.valkey.hgetall(ROOMS_KEY));
    // Organizations side by side, so that one with too many rooms holds up only its own
    for (const [orgId, own] of Map.groupBy(rooms, ([, owner]) => owner)) {
      if (this.reporting.has(orgId)) continue;
      const eventIds = own.map(([eventId]) => eventId);
      this.reporting.set(orgId, this.reportEach(orgId, eventIds).finally(() => this.reporting.delete(orgId)));
    }
    await Promise.all(this.reporting.values());
  }

  // ponytail: an organization's rooms one after the other. Once one has hundreds open at the same time, do a few of them side by side.
  private async reportEach(orgId: string, eventIds: string[]): Promise<void> {
    for (const eventId of eventIds) {
      try {
        const reporter = `room:{${eventId}}:reporter`;
        if (!(await this.valkey.set(reporter, '1', 'PX', REPORT_MS - 100, 'NX'))) continue;
        const event = await this.report(orgId, eventId);
        const now = this.clock.now().getTime();
        if (event.startsAt <= now) await this.valkey.hdel(ROOMS_KEY, eventId);
        else await this.valkey.pexpire(reporter, untilNextReport(event, now) - 100);
      } catch (error) {
        // One room's trouble is not the others'
        this.logger.warn(`Waiting room ${eventId} not reported: ${describeError(error)}`);
      }
    }
  }

  /** From Valkey, so that a crowd that joins does not reach Postgres. */
  private async known(orgId: string, eventId: string): Promise<RoomEvent | null> {
    const [owner, event] = await Promise.all([this.valkey.hget(ROOMS_KEY, eventId), this.valkey.get(roomKeys(eventId).event)]);
    return owner === orgId && event ? (JSON.parse(event) as RoomEvent) : null;
  }

  /** Once for everyone who asks in the same moment. */
  private open(orgId: string, eventId: string): Promise<RoomEvent> {
    const key = `${orgId}:${eventId}`;
    const opening = this.opening.get(key) ?? this.openNow(orgId, eventId).finally(() => this.opening.delete(key));
    this.opening.set(key, opening);
    return opening;
  }

  private async openNow(orgId: string, eventId: string): Promise<RoomEvent> {
    const event = await this.report(orgId, eventId);
    if (event.startsAt > this.clock.now().getTime()) await this.valkey.hset(ROOMS_KEY, eventId, orgId);
    return event;
  }

  private async report(orgId: string, eventId: string): Promise<RoomEvent> {
    const [found] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ status: events.status, opensAt: events.salesOpenAt, startsAt: events.startsAt })
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.waitingRoom, true))),
    );
    if (!found || found.status === 'draft') throw new NotFoundException('This event has no waiting room');
    const now = this.clock.now().getTime();
    const startsAt = found.startsAt.getTime();
    // Counting takes a look at every seat, which an event that sells nothing any more does not need
    const placesLeft = found.status === 'closed' || startsAt <= now ? 0 : await this.placesLeft(orgId, eventId);
    const event: RoomEvent = { status: found.status, opensAt: found.opensAt?.getTime() ?? null, startsAt, placesLeft };
    await this.valkey.set(roomKeys(eventId).event, JSON.stringify(event), 'PX', untilNextReport(event, now) + GRACE_MS);
    return event;
  }

  /** Takes expired holds back first: with nobody inside there is no one else whose request would. */
  private async placesLeft(orgId: string, eventId: string): Promise<number> {
    await this.holds.reclaimAllExpiredHolds(orgId, eventId);
    const { sections } = await this.inventory.availability(orgId, eventId);
    return sections.reduce((sum, { available }) => sum + available, 0);
  }
}

/** The report before the opening is due when it opens, so that from then on the gate has one that is new. */
function untilNextReport({ status, opensAt }: RoomEvent, now: number): number {
  if (status === 'closed') return IDLE_REPORT_MS;
  return Math.min(IDLE_REPORT_MS, Math.max(REPORT_MS, (opensAt ?? now) - now));
}
