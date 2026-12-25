import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq, or } from 'drizzle-orm';
import {
  AUDIT_TARGET_TYPE,
  DATE_SCOPE,
  EVENT_STATUS,
  type EventSetup,
  salesEndOf,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { peopleOf } from '@/common/db/event-people.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertBatchesFitNewSalesEnd } from '@/modules/catalog/domain/batches.js';
import { assertNotCancelled } from '@/modules/catalog/domain/event-state.js';
import { computeEventVersion } from '@/modules/catalog/domain/event-version.js';
import { assertDatesFit, assertIsDate } from '@/modules/catalog/domain/series.js';
import { findEventRows, findPrices } from '@/modules/catalog/repositories/event-setups.js';
import { isComingDateOf, lockSeries } from '@/modules/catalog/repositories/series.js';
import { findVenue } from '@/modules/catalog/repositories/venues.js';
import type { EventTimes } from '@/modules/catalog/types/domain.js';
import type { EventAction, WhichDates } from '@/modules/catalog/types/services.js';
import { loadUnopenedBatches } from '@/modules/inventory/services/set-batches.js';

/** Events as their organizers set them up: read, locked and changed, one or all dates of a series together. */
@Injectable()
export class SetupsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * The same change for an event and for the other dates of `scope` that `isIncluded` lets through, all of them or none. Answers the event, and which were changed.
   * `change` refuses what cannot be. For the other dates it should never have to: `isIncluded` leaves out those that it would refuse.
   */
  changeDates(
    principal: Principal,
    eventId: string,
    scope: WhichDates,
    change: (tx: Tx, event: EventSetup) => Promise<void>,
    isIncluded: (other: EventSetup, event: EventSetup) => boolean = () => true,
  ): Promise<{ setup: EventSetup; changedIds: string[] }> {
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { event, others } = await this.lock(tx, eventId, scope);
      const dates = [event, ...others.filter((other) => isIncluded(other, event))];
      assertNotCancelled(event.cancelledAt);
      await this.applyToEachDate(tx, event, dates, (date) => change(tx, date));
      return { setup: await this.find(tx, eventId), changedIds: dates.map(({ id }) => id) };
    });
  }

  /** One after the other. Whoever looks at one date (`event`) and changes all of them has to read which of the others is in the way. */
  async applyToEachDate(
    tx: Tx,
    event: EventSetup,
    dates: EventSetup[],
    change: (date: EventSetup) => Promise<void>,
  ): Promise<void> {
    for (const date of dates) {
      try {
        await change(date);
      } catch (error) {
        if (date.id !== event.id && error instanceof DomainError) {
          error.addEventContext(await this.formatDay(tx, date), {
            eventId: date.id,
            startsAt: date.startsAt,
          });
        }
        throw error;
      }
    }
  }

  /**
   * Locks an event, so that of two people changing or publishing it one waits and then sees what the other did. Not its key: buyers go on
   * holding tickets. Of a series all rows are locked before that: what its dates may be together is checked against all of them.
   * `others`: the other coming dates of its series, when `scope` asks for them.
   */
  async lock(
    tx: Tx,
    eventId: string,
    scope?: WhichDates,
  ): Promise<{ event: EventSetup; others: EventSetup[] }> {
    const { seriesId, isPass } = firstOrNotFound(
      await tx
        .select({ seriesId: events.seriesId, isPass: events.isPass })
        .from(events)
        .where(eq(events.id, eventId)),
      'Event',
    );
    if (seriesId !== null) {
      await lockSeries(tx, seriesId);
    }
    if (scope === DATE_SCOPE.ALL_COMING) {
      assertIsDate({ isPass });
    }
    const withOthers = scope !== undefined && seriesId !== null;
    const others = withOthers ? isComingDateOf(seriesId, this.clock.now()) : undefined;
    const locked = await tx
      .select({ id: events.id })
      .from(events)
      .where(or(eq(events.id, eventId), others))
      .orderBy(events.id)
      .for('no key update');

    const isDeletedMeanwhile = !locked.some(({ id }) => id === eventId);
    if (isDeletedMeanwhile) {
      throw new NotFoundException('Event not found');
    }
    const setups = await this.findAll(
      tx,
      locked.map(({ id }) => id),
    );
    const event = setups.find(({ id }) => id === eventId)!;
    return { event, others: setups.filter(({ id }) => id !== eventId) };
  }

  /** Of all dates of a series together. Asked once everything is written, and with the series locked. */
  async assertSeriesDatesFit(tx: Tx, seriesId: string | null): Promise<void> {
    if (seriesId === null) {
      return;
    }
    const comingDates = await tx
      .select({ startsAt: events.startsAt })
      .from(events)
      .where(isComingDateOf(seriesId, this.clock.now()));
    assertDatesFit(comingDates.map(({ startsAt }) => startsAt));
  }

  /** Asked wherever online sales may end sooner than they did. The batches of a draft are looked at when it goes on sale. */
  async assertBatchesFitSalesEnd(
    tx: Tx,
    { id, status, isPass, ticketTypes }: EventSetup,
    times: EventTimes,
  ): Promise<void> {
    if (status === EVENT_STATUS.DRAFT) {
      return;
    }
    const now = this.clock.now();
    const typeNames = new Map(ticketTypes.map((type) => [type.id, type.name]));
    const unopened = await loadUnopenedBatches(tx, id, { salesOpenAt: times.salesOpenAt, now });
    assertBatchesFitNewSalesEnd(
      unopened.map((batch) => ({ ...batch, ticketType: typeNames.get(batch.ticketTypeId)! })),
      { salesEndAt: salesEndOf(times), isPass },
      now,
    );
  }

  record(
    tx: Tx,
    principal: Principal,
    action: EventAction,
    eventId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(tx, principal.orgId, {
      actor: auditActorFor(principal),
      action,
      target: { type: AUDIT_TARGET_TYPE.EVENT, id: eventId },
      metadata,
    });
  }

  async find(tx: Tx, eventId: string): Promise<EventSetup> {
    return firstOrNotFound(await this.findAll(tx, [eventId]), 'Event');
  }

  /** The soonest first. */
  private async findAll(tx: Tx, eventIds: string[]): Promise<EventSetup[]> {
    const rows = await findEventRows(tx, eventIds);
    const pricesOf = await findPrices(tx, eventIds);
    const peopleOfEvent = await peopleOf(tx, this.storage, eventIds);

    return rows.map((row) => {
      const { seriesId, isPass, explore, stoppedBecause, cancelledAt, visit, ...rest } = row;
      const { video: videoFile, ...columns } = rest;
      const { ticketTypes, sectionLimits } = pricesOf(row.id);
      const people = peopleOfEvent(row.id);
      const video = this.storage.toShownVideo(videoFile);
      const content = { ...columns, poster: this.storage.toPicture(row.poster), ticketTypes };
      const version = computeEventVersion(content, { sectionLimits, video, people, visit });
      return {
        ...content,
        video,
        ...visit,
        ...people,
        sectionLimits,
        seriesId,
        isPass,
        explore,
        stoppedBecause,
        cancelledAt,
        version,
      };
    });
  }

  private async formatDay(tx: Tx, { venueId, startsAt }: EventSetup): Promise<string> {
    const { timezone } = await findVenue(tx, venueId);
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'long',
      timeZone: timezone,
    }).format(startsAt);
  }
}
