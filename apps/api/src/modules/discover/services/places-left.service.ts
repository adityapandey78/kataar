import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray, or, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { PLACES_LEFT, type PlacesLeft } from '@kataar/shared';
import { assertConnected, VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { stands, ticketsInHold, waiting } from '@/common/db/hold-size.js';
import { bookings, holds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { placesLeft } from '@/modules/discover/domain/places-left.js';

/** An event is counted at most about once in this time, however many people are looking. */
const REMEMBER_SECONDS = 30;
const keyOf = (eventId: string) => `discover:left:${eventId}`;

export interface House {
  id: string;
  orgId: string;
  capacity: number;
}

/**
 * Whether there is room, in a word. Holds and bookings are not public, so they are counted inside each organization.
 * Every page of a store asks for this, so without Valkey it counts each time instead of failing.
 */
@Injectable()
export class PlacesLeftService {
  /** Events being counted at this moment, each with the count it is part of. */
  private readonly counting = new Map<string, Promise<Map<string, PlacesLeft>>>();

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly tenantDb: TenantDb,
  ) {}

  async of(houses: House[]): Promise<Map<string, PlacesLeft>> {
    if (houses.length === 0) return new Map();
    const remembered = await this.unlessDown(() => this.valkey.mget(houses.map(({ id }) => keyOf(id))));
    const left = new Map<string, PlacesLeft>();
    houses.forEach(({ id }, i) => {
      const word = PLACES_LEFT.find((known) => known === remembered?.[i]);
      if (word) left.set(id, word);
    });

    // One organization after another, so that one visitor never uses up the database connections
    for (const [orgId, theirs] of Map.groupBy(houses.filter(({ id }) => !left.has(id)), (house) => house.orgId)) {
      for (const words of await Promise.all(this.countOnce(orgId, theirs))) for (const [id, word] of words) left.set(id, word);
    }
    return left;
  }

  /** Everyone who asks while an event is being counted waits for that one count. */
  private countOnce(orgId: string, houses: House[]): Promise<Map<string, PlacesLeft>>[] {
    const uncounted = houses.filter(({ id }) => !this.counting.has(id));
    if (uncounted.length > 0) {
      const count = this.count(orgId, uncounted).finally(() => uncounted.forEach(({ id }) => this.counting.delete(id)));
      for (const { id } of uncounted) this.counting.set(id, count);
    }
    return [...new Set(houses.map(({ id }) => this.counting.get(id)!))];
  }

  private async count(orgId: string, houses: House[]): Promise<Map<string, PlacesLeft>> {
    const taken = await this.taken(orgId, houses.map(({ id }) => id));
    const words = new Map(houses.map(({ id, capacity }) => [id, placesLeft(capacity, taken.get(id) ?? 0)]));
    for (const [id, word] of words) await this.unlessDown(() => this.valkey.set(keyOf(id), word, 'EX', REMEMBER_SECONDS));
    return words;
  }

  /** Without a connection a command would wait for the next one, and Explore with it. */
  private async unlessDown<T>(ask: () => Promise<T>): Promise<T | null> {
    try {
      assertConnected(this.valkey);
      return await ask();
    } catch {
      return null;
    }
  }

  private taken(orgId: string, eventIds: string[]): Promise<Map<string, number>> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const counts = await tx
        .select({ eventId: holds.eventId, tickets: sql<number>`sum(${ticketsInHold})`.mapWith(Number) })
        .from(holds)
        .leftJoin(bookings, eq(bookings.holdId, holds.id))
        .where(sql`${inArray(holds.eventId, eventIds)} and ${or(stands, waiting(this.clock.now()))}`)
        .groupBy(holds.eventId);
      return new Map(counts.map(({ eventId, tickets }) => [eventId, tickets]));
    });
  }
}
