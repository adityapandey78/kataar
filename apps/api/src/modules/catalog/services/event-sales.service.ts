import { Inject, Injectable } from '@nestjs/common';
import { eq, isNotNull } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  EVENT_STATUS,
  type EventSetup,
  type EventStatus,
  PERMISSION,
  type PublicEventStatus,
  salesEndOf,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { assertBatchesFit, validateBatches } from '@/modules/catalog/domain/batches.js';
import {
  assertIsLatestVersion,
  assertNoOtherStopped,
  assertNotStopped,
  assertPublished,
  nextStatusOnPublish,
} from '@/modules/catalog/domain/event-state.js';
import {
  assertOpensInFuture,
  assertSalesNotOpened,
  assertStillToCome,
  assertTimesFit,
} from '@/modules/catalog/domain/event-times.js';
import { assertNotTooManySeats, assertPassFits } from '@/modules/catalog/domain/series.js';
import type { ChangeOpeningDto } from '@/modules/catalog/dto/change-event.dto.js';
import { findSharedSections } from '@/modules/catalog/repositories/series.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { WhichDates } from '@/modules/catalog/types/services.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';

/** The sales of an event: puts drafts on sale, moves the opening, closes and reopens. */
@Injectable()
export class EventSalesService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly inventory: InventoryService,
    private readonly rooms: RoomsService,
    private readonly checks: ChecksService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async publish(
    principal: Principal,
    eventId: string,
    version: string | undefined,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const now = this.clock.now();

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, scope);
      const status = nextStatusOnPublish(event.status);
      await assertNothingStopped(tx);
      assertIsLatestVersion(event.version, version);

      const drafts = [event, ...others.filter((other) => other.status === EVENT_STATUS.DRAFT)];
      if (drafts.length > 1) {
        const draftIds = drafts.map(({ id }) => id);
        assertNotTooManySeats(await this.inventory.countSeats(tx, draftIds), drafts.length);
      }
      await this.setups.applyToEachDate(tx, event, drafts, (draft) =>
        this.publishDraft(tx, principal, draft, status, now),
      );
      if (event.seriesId !== null) {
        assertPassFits(await findSharedSections(tx, event.seriesId, this.clock.now()));
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** Closes or reopens the sales of a published event. Holds already placed can still be paid for. */
  async setSales(
    principal: Principal,
    eventId: string,
    status: PublicEventStatus,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup, changedIds } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, event) => {
        assertPublished(event.status);
        // Also to closing it: they would read that it worked, and Kataar would open it again
        assertNotStopped(event.stoppedBecause);
        if (event.status === status) {
          return;
        }
        if (status === EVENT_STATUS.ON_SALE) {
          await assertNothingStopped(tx);
        }
        await tx.update(events).set({ status }).where(eq(events.id, event.id));
        const action =
          status === EVENT_STATUS.CLOSED
            ? AUDIT_ACTION.EVENT_SALES_CLOSED
            : AUDIT_ACTION.EVENT_SALES_REOPENED;
        await this.setups.record(tx, principal, action, event.id);
      },
      (other) => other.status !== EVENT_STATUS.DRAFT && other.stoppedBecause === null,
    );
    await this.refreshRooms(principal, changedIds);
    return setup;
  }

  async changeOpening(
    principal: Principal,
    eventId: string,
    { salesOpenAt, waitingRoom }: ChangeOpeningDto,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const now = this.clock.now();
    const opensAt = salesOpenAt === null ? now : new Date(salesOpenAt);
    const { setup, changedIds } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, event) => {
        assertPublished(event.status);
        assertSalesNotOpened(event.salesOpenAt, now);
        if (salesOpenAt !== null) {
          assertOpensInFuture(opensAt, now);
        }
        assertTimesFit({ ...event, salesOpenAt: opensAt });
        // Nobody notices by themselves that no early bird is left. No sales have opened, so all of them can still get other times
        for (const type of event.ticketTypes) {
          validateBatches(type, type.batches, { opensAt, endsAt: salesEndOf(event) });
        }
        await tx
          .update(events)
          .set({ salesOpenAt: opensAt, waitingRoom })
          .where(eq(events.id, event.id));
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_OPENING_CHANGED, event.id);
      },
      (other) =>
        other.status !== EVENT_STATUS.DRAFT &&
        other.salesOpenAt !== null &&
        other.salesOpenAt > now,
    );
    await this.refreshRooms(principal, changedIds);
    return setup;
  }

  private async publishDraft(
    tx: Tx,
    principal: Principal,
    draft: EventSetup,
    status: EventStatus,
    now: Date,
  ): Promise<void> {
    const { id, onExplore, ticketTypes } = draft;
    const { orgId } = principal;
    // A draft may have waited past its own start, or past its early bird
    assertStillToCome(draft, now);
    assertBatchesFit(ticketTypes, draft, now);
    await tx.update(events).set({ status, publishedAt: now }).where(eq(events.id, id));
    await this.inventory.stockEvent(tx, orgId, id);
    if (onExplore) {
      await this.checks.requestCheck(tx, orgId, id);
    }
    await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_PUBLISHED, id);
  }

  private async refreshRooms({ orgId }: Principal, eventIds: string[]): Promise<void> {
    for (const eventId of eventIds) {
      await this.rooms.refresh(orgId, eventId);
    }
  }
}

/** Whoever has one event stopped by Kataar cannot put any other on sale. */
const assertNothingStopped = async (tx: Tx): Promise<void> => {
  const [stopped] = await tx
    .select({ name: events.name })
    .from(events)
    .where(isNotNull(events.stoppedBecause))
    .limit(1);
  assertNoOtherStopped(stopped?.name ?? null);
};
