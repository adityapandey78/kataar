import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { PLACES_LEFT_OPTIONS, type PlacesLeft } from '@kataar/shared';
import { InFlightLoads } from '@/common/cache/in-flight-loads.js';
import { assertConnected, VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { takenPlaces } from '@/common/db/free-places.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import { toPlacesLeft } from '@/modules/discover/domain/places-left.js';
import type { EventCapacity } from '@/modules/discover/types/services.js';

/** An event is counted at most about once in this time, however many people are looking. */
const REMEMBER_SECONDS = 30;
const keyOf = (eventId: string) => `discover:left:${eventId}`;

/**
 * Whether there is room, in a word. Holds and bookings are not public, so they are counted inside each organization.
 * Every page of a store asks for this, so without Valkey it counts each time instead of failing.
 */
@Injectable()
export class PlacesLeftService {
  private readonly counting = new InFlightLoads<PlacesLeft>();

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly tenantDb: TenantDb,
  ) {}

  async countPlacesLeft(events: EventCapacity[]): Promise<Map<string, PlacesLeft>> {
    if (events.length === 0) {
      return new Map();
    }
    const placesLeft = await this.readRemembered(events.map(({ id }) => id));
    const notRemembered = events.filter(({ id }) => !placesLeft.has(id));

    // One organization after another, so that one visitor never uses up the database connections
    for (const [orgId, ofOrg] of Map.groupBy(notRemembered, (event) => event.orgId)) {
      const counted = await this.counting.of(
        ofOrg.map(({ id }) => id),
        (ids) =>
          this.countInOrganization(
            orgId,
            ofOrg.filter(({ id }) => ids.includes(id)),
          ),
      );
      for (const [id, left] of counted) {
        placesLeft.set(id, left);
      }
    }
    return placesLeft;
  }

  private async readRemembered(eventIds: string[]): Promise<Map<string, PlacesLeft>> {
    const answers = await this.orNullWithoutValkey(() => this.valkey.mget(eventIds.map(keyOf)));
    const remembered = new Map<string, PlacesLeft>();
    eventIds.forEach((id, i) => {
      const left = PLACES_LEFT_OPTIONS.find((option) => option === answers?.[i]);
      if (left) {
        remembered.set(id, left);
      }
    });
    return remembered;
  }

  private async countInOrganization(
    orgId: string,
    events: EventCapacity[],
  ): Promise<Map<string, PlacesLeft>> {
    const taken = await this.tenantDb.withTenant(orgId, (tx) =>
      takenPlaces(
        tx,
        events.map(({ id }) => id),
        this.clock.now(),
      ),
    );
    const placesLeft = new Map(
      events.map(({ id, capacity }) => [id, toPlacesLeft(capacity, taken.get(id) ?? 0)]),
    );
    for (const [id, left] of placesLeft) {
      await this.orNullWithoutValkey(() =>
        this.valkey.set(keyOf(id), left, 'EX', REMEMBER_SECONDS),
      );
    }
    return placesLeft;
  }

  /** Without a connection a command would wait for the next one, and Explore with it. */
  private async orNullWithoutValkey<T>(command: () => Promise<T>): Promise<T | null> {
    try {
      assertConnected(this.valkey);
      return await command();
    } catch {
      return null;
    }
  }
}
