import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import {
  EVENT_STATUS,
  MINUTE_MS,
  TOKEN_PURPOSE,
  importTokenKey,
  type RoomEvent,
  type RoomFigures,
  roomKeys,
  type RoomPass,
  ROOMS_KEY,
  salesEndOf,
  signToken,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Buyer } from '@/common/types/principal.js';
import { ENV, type Env } from '@/config/env.js';
import {
  assertEventOnSale,
  assertStillSelling,
} from '@/modules/inventory/domain/hold-lifecycle.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import type { EventWithRoom } from '@/modules/rooms/types/services.js';
import { BotCheck } from '@/modules/shield/services/bot-check.js';

const REPORT_MS = 2_000;
/** For a room that opens later than this, or is closed: nothing in it changes that the gate has to know at once. */
const IDLE_REPORT_MS = MINUTE_MS;
/** How long after a report is due the gate stops calling people. */
const GRACE_MS = 8_000;
/** How long a buyer has to join with a pass. */
const PASS_MS = 10 * MINUTE_MS;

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
    private readonly botCheck: BotCheck,
  ) {
    this.key = importTokenKey(env.GATE_SECRET);
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.reportAll().catch((error: unknown) =>
        this.logger.warn(`Waiting rooms not reported: ${describeError(error)}`),
      );
    }, REPORT_MS).unref();
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
    }
    await Promise.all(this.reporting.values());
  }

  /** Proves to the gate who the buyer is, and that their browser has solved the check for bots. The first one to ask opens the room. */
  async issuePass(buyer: Buyer, eventId: string, check?: string): Promise<RoomPass> {
    const { orgId, userId } = buyer;
    const event =
      (await this.readLastReport(orgId, eventId)) ?? (await this.openOnce(orgId, eventId));
    const now = this.clock.now();
    assertEventOnSale(event.status);
    assertStillSelling(event, now);
    await this.botCheck.requirePassed(eventId, userId, check);
    // Before the first opening nobody can have bought, so the crowd that waits for it does not reach Postgres
    const hasOpenedBefore = event.opensAgain || (event.opensAt ?? 0) <= now.getTime();
    // Not compared with null: in a report by an API from before there were limits it is missing
    if (event.maxTicketsPerPerson && hasOpenedBefore) {
      await this.holds.assertMayHaveMore(buyer, eventId, event.maxTicketsPerPerson);
    }
    return {
      pass: await signToken(await this.key, {
        purpose: TOKEN_PURPOSE.PASS,
        eventId,
        buyerId: userId,
        number: null,
        until: now.getTime() + PASS_MS,
      }),
    };
  }

  /** After the organizer changed the event, so that the gate does not go by the old one until the next report is due. */
  refresh(orgId: string, eventId: string): Promise<void> {
    return this.warnOnFailure(eventId, async () => {
      if ((await this.valkey.hget(ROOMS_KEY, eventId)) !== orgId) {
        return;
      }
      // Whatever goes wrong now, or if a report that is on its way still tells the old, the next one is due at once
      await this.valkey.del(reporterOf(eventId));
      await this.reportAndPlanNext(orgId, eventId);
    });
  }

  /** The queue in numbers, for its organizer. All zero until someone joins. */
  async loadFigures(orgId: string, eventId: string): Promise<RoomFigures> {
    if (!(await this.findEvent(orgId, eventId))) {
      throw noRoom();
    }
    const { last, queue, inside } = roomKeys(eventId);
    const [joined, [called, arrived], choosing] = await Promise.all([
      this.valkey.get(last).then(Number),
      this.valkey.hmget(queue, 'called', 'arrived').then((counts) => counts.map(Number)),
      this.valkey.zcount(inside, this.clock.now().getTime(), '+inf'),
    ]);
    return { joined, waiting: Math.max(0, joined - called!), letIn: arrived!, choosing };
  }

  /** Tells the gate about every room. Of all processes, whoever comes to a room first does it. */
  async reportAll(): Promise<void> {
    const rooms = Object.entries(await this.valkey.hgetall(ROOMS_KEY));
    // Organizations side by side, so that one with too many rooms holds up only its own
    for (const [orgId, roomsOfOrg] of Map.groupBy(rooms, ([, owner]) => owner)) {
      if (this.reporting.has(orgId)) {
        continue;
      }
      const eventIds = roomsOfOrg.map(([eventId]) => eventId);
      this.reporting.set(
        orgId,
        this.reportEach(orgId, eventIds).finally(() => this.reporting.delete(orgId)),
      );
    }
    await Promise.all(this.reporting.values());
  }

  // ponytail: an organization's rooms one after the other. Once one has hundreds open at the same time, do a few of them side by side.
  private async reportEach(orgId: string, eventIds: string[]): Promise<void> {
    for (const eventId of eventIds) {
      // One room's trouble is not the others'
      await this.warnOnFailure(eventId, async () => {
        const isOurs = await this.valkey.set(reporterOf(eventId), '1', 'PX', REPORT_MS - 100, 'NX');
        if (isOurs) {
          await this.reportAndPlanNext(orgId, eventId);
        }
      });
    }
  }

  private async reportAndPlanNext(orgId: string, eventId: string): Promise<void> {
    const event = await this.report(orgId, eventId);
    const now = this.clock.now().getTime();
    if (!event) {
      // Switched off: the gate must not go on with it
      await this.valkey.del(roomKeys(eventId).event);
      await this.valkey.hdel(ROOMS_KEY, eventId);
      return;
    }
    if (salesEndOf(event) <= now) {
      await this.valkey.hdel(ROOMS_KEY, eventId);
      return;
    }
    await this.valkey.pexpire(reporterOf(eventId), untilNextReport(event, now) - 100);
  }

  private async warnOnFailure(eventId: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.logger.warn(`Waiting room ${eventId} not reported: ${describeError(error)}`);
    }
  }

  /** From Valkey, so that a crowd that joins does not reach Postgres. */
  private async readLastReport(orgId: string, eventId: string): Promise<RoomEvent | null> {
    const [owner, event] = await Promise.all([
      this.valkey.hget(ROOMS_KEY, eventId),
      this.valkey.get(roomKeys(eventId).event),
    ]);
    return owner === orgId && event ? (JSON.parse(event) as RoomEvent) : null;
  }

  /** Once for everyone who asks in the same moment. */
  private openOnce(orgId: string, eventId: string): Promise<RoomEvent> {
    const key = `${orgId}:${eventId}`;
    const opening =
      this.opening.get(key) ??
      this.openRoom(orgId, eventId).finally(() => this.opening.delete(key));
    this.opening.set(key, opening);
    return opening;
  }

  private async openRoom(orgId: string, eventId: string): Promise<RoomEvent> {
    const event = await this.report(orgId, eventId);
    if (!event) {
      throw noRoom();
    }
    if (salesEndOf(event) > this.clock.now().getTime()) {
      await this.valkey.hset(ROOMS_KEY, eventId, orgId);
    }
    return event;
  }

  private async findEvent(orgId: string, eventId: string): Promise<EventWithRoom | null> {
    const [event] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({
          status: events.status,
          salesOpenAt: events.salesOpenAt,
          startsAt: events.startsAt,
          salesEndAt: events.salesEndAt,
          holdTtlSeconds: events.holdTtlSeconds,
          maxTicketsPerPerson: events.maxTicketsPerPerson,
        })
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.waitingRoom, true))),
    );
    if (!event || event.status === EVENT_STATUS.DRAFT) {
      return null;
    }
    return { ...event, status: event.status };
  }

  /** Tells the gate about the event. Null when this organization has no such event, or it has no waiting room. */
  private async report(orgId: string, eventId: string): Promise<RoomEvent | null> {
    const event = await this.findEvent(orgId, eventId);
    if (!event) {
      return null;
    }
    const now = this.clock.now().getTime();
    const opening = await this.loadOpening(orgId, eventId, event, now);
    const report: RoomEvent = {
      status: event.status,
      opensAt: opening.at?.getTime() ?? null,
      opensAgain: !opening.isFirst,
      startsAt: event.startsAt.getTime(),
      salesEndAt: event.salesEndAt?.getTime() ?? null,
      placesLeft: opening.placesLeft,
      maxTicketsPerPerson: event.maxTicketsPerPerson,
    };
    await this.valkey.set(
      roomKeys(eventId).event,
      JSON.stringify(report),
      'PX',
      untilNextReport(report, now) + GRACE_MS,
    );
    return report;
  }

  private async loadOpening(orgId: string, eventId: string, event: EventWithRoom, now: number) {
    const sellsNothing = event.status === EVENT_STATUS.CLOSED || salesEndOf(event).getTime() <= now;
    if (sellsNothing) {
      // Counting takes a look at every seat, which such an event does not need any more
      return { at: event.salesOpenAt, isFirst: true, placesLeft: 0 };
    }
    // Expired holds first: with nobody inside there is no one else whose request would take them back
    await this.holds.reclaimAllExpiredHolds(orgId, eventId);
    return this.inventory.loadOpening(orgId, eventId, event);
  }
}

/** Which process reports the room, until the next report is due. */
const reporterOf = (eventId: string) => `room:{${eventId}}:reporter`;

const noRoom = () => new NotFoundException('This event has no waiting room');

/** The report before the opening is due when it opens, so that from then on the gate has one that is new. */
const untilNextReport = ({ status, opensAt }: RoomEvent, now: number): number => {
  if (status === EVENT_STATUS.CLOSED) {
    return IDLE_REPORT_MS;
  }
  return Math.min(IDLE_REPORT_MS, Math.max(REPORT_MS, (opensAt ?? now) - now));
};
