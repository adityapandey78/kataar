import { createHash } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import {
  AUDIT_TARGET_TYPE,
  type AuditAction,
  DATE_SCOPE,
  type DateScope,
  EVENT_STATUS,
  type EventSetup,
  salesEndOf,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import type { Tx } from '@/common/db/db.js';
import { peopleOf } from '@/common/db/event-people.js';
import { exploreColumns } from '@/common/db/explore-state.js';
import {
  events,
  eventSections,
  isItsVideo,
  mediaFiles,
  posterOf,
  ticketBatches,
  ticketTypes,
  videoOf,
  visitOf,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Principal } from '@/common/types/principal.js';
import { assertBatchesFollow } from '@/modules/catalog/domain/batches.js';
import { assertNotCancelled, type EventTimes } from '@/modules/catalog/domain/event-rules.js';
import { assertDatesFit, assertIsDate } from '@/modules/catalog/domain/series.js';
import { findVenue } from '@/modules/catalog/services/venues.service.js';
import { unopenedBatches } from '@/modules/inventory/services/set-batches.js';

export type EventAction = Extract<AuditAction, `event.${string}`>;
/** With `DATE_SCOPE.ALL_COMING` also for every other date of its series that is still to come. A pass is no date, and what is cancelled does not come. */
export type WhichDates = DateScope | undefined;

/**
 * Whoever changes a series waits here for the one before. In a statement of its own, so that the next one also sees the dates which that one
 * added. All of its rows, in the order of their ids: the first date, which it is named after, may have been deleted as a draft.
 */
export const lockSeries = async (tx: Tx, seriesId: string): Promise<void> => {
  await tx
    .select({ id: events.id })
    .from(events)
    .where(eq(events.seriesId, seriesId))
    .orderBy(events.id)
    .for('no key update');
};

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
   * The same change for an event and for the other dates it `goesAlong` to, all of them or none. Answers the event, and which were changed.
   * `change` refuses what cannot be; to the dates that go along it would never have to.
   */
  each(
    principal: Principal,
    eventId: string,
    which: WhichDates,
    change: (tx: Tx, event: EventSetup) => Promise<void>,
    goesAlong: (other: EventSetup, event: EventSetup) => boolean = () => true,
  ): Promise<{ setup: EventSetup; changed: string[] }> {
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { event, others } = await this.lock(tx, eventId, which);
      const all = [event, ...others.filter((other) => goesAlong(other, event))];
      // Everybody has been told that it is off. Another date that is off goes along with nothing (`others`)
      assertNotCancelled(event.cancelledAt);
      await this.onEach(tx, event, all, (one) => change(tx, one));
      return { setup: await this.find(tx, eventId), changed: all.map(({ id }) => id) };
    });
  }

  /** One after the other. Whoever looks at one date and changes all has to read which of the others is in the way. */
  async onEach(
    tx: Tx,
    event: EventSetup,
    all: EventSetup[],
    change: (one: EventSetup) => Promise<void>,
  ): Promise<void> {
    for (const one of all) {
      try {
        await change(one);
      } catch (error) {
        if (one.id !== event.id && error instanceof DomainError) {
          error.happenedTo(await this.dayOf(tx, one), { eventId: one.id, startsAt: one.startsAt });
        }
        throw error;
      }
    }
  }

  /**
   * Locks an event, so that of two people changing or publishing it one waits and then sees what the other did. Not its key: buyers go on
   * holding tickets. Of a series all rows are locked before that: what its dates may be together is checked against all of them.
   */
  async lock(
    tx: Tx,
    eventId: string,
    which?: WhichDates,
  ): Promise<{ event: EventSetup; others: EventSetup[] }> {
    const [found] = await tx
      .select({ seriesId: events.seriesId, isPass: events.isPass })
      .from(events)
      .where(eq(events.id, eventId));
    if (!found) {
      throw new NotFoundException('Event not found');
    }
    const { seriesId } = found;
    if (seriesId !== null) {
      await lockSeries(tx, seriesId);
    }
    if (which === DATE_SCOPE.ALL_COMING) {
      assertIsDate(found);
    }
    const others =
      which === undefined || seriesId === null
        ? undefined
        : and(
            eq(events.seriesId, seriesId),
            eq(events.isPass, false),
            isNull(events.cancelledAt),
            gt(events.startsAt, this.clock.now()),
          );
    const locked = await tx
      .select({ id: events.id })
      .from(events)
      .where(or(eq(events.id, eventId), others))
      .orderBy(events.id)
      .for('no key update');
    // Deleted by whoever we waited for
    if (!locked.some(({ id }) => id === eventId)) {
      throw new NotFoundException('Event not found');
    }
    const setups = await this.findAll(
      tx,
      locked.map(({ id }) => id),
    );
    return {
      event: setups.find(({ id }) => id === eventId)!,
      others: setups.filter(({ id }) => id !== eventId),
    };
  }

  /** Of all dates of a series together. Asked once everything is written, and with the series locked. */
  async checkDates(tx: Tx, seriesId: string | null): Promise<void> {
    if (seriesId === null) {
      return;
    }
    const coming = await tx
      .select({ startsAt: events.startsAt })
      .from(events)
      .where(
        and(
          eq(events.seriesId, seriesId),
          eq(events.isPass, false),
          isNull(events.cancelledAt),
          gt(events.startsAt, this.clock.now()),
        ),
      );
    assertDatesFit(coming.map(({ startsAt }) => startsAt));
  }

  /** Asked wherever online sales may end sooner than they did. The batches of a draft are looked at when it goes on sale. */
  async checkBatches(
    tx: Tx,
    { id, status, isPass, ticketTypes }: EventSetup,
    times: EventTimes,
  ): Promise<void> {
    if (status === EVENT_STATUS.DRAFT) {
      return;
    }
    const now = this.clock.now();
    const names = new Map(ticketTypes.map((type) => [type.id, type.name]));
    const unopened = await unopenedBatches(tx, id, { salesOpenAt: times.salesOpenAt, now });
    assertBatchesFollow(
      unopened.map((batch) => ({ ...batch, ticketType: names.get(batch.ticketTypeId)! })),
      { salesEndAt: salesEndOf(times), isPass },
      now,
    );
  }

  private async dayOf(tx: Tx, { venueId, startsAt }: EventSetup): Promise<string> {
    const { timezone } = await findVenue(tx, venueId);
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'long',
      timeZone: timezone,
    }).format(startsAt);
  }

  record(
    tx: Tx,
    principal: Principal,
    action: EventAction,
    id: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(tx, principal.orgId, {
      actor: auditActorFor(principal),
      action,
      target: { type: AUDIT_TARGET_TYPE.EVENT, id },
      metadata,
    });
  }

  async find(tx: Tx, eventId: string): Promise<EventSetup> {
    const [event] = await this.findAll(tx, [eventId]);
    if (!event) {
      throw new NotFoundException('Event not found');
    }
    return event;
  }

  /** The soonest first. */
  private async findAll(tx: Tx, ids: string[]): Promise<EventSetup[]> {
    const found = await tx
      .select({
        id: events.id,
        seriesId: events.seriesId,
        isPass: events.isPass,
        venueId: events.venueId,
        name: events.name,
        poster: posterOf(events),
        video: videoOf(events),
        description: events.description,
        category: events.category,
        type: events.type,
        suggestedType: events.suggestedType,
        minAge: events.minAge,
        allAges: events.allAges,
        languages: events.languages,
        terms: events.terms,
        visit: visitOf(events),
        startsAt: events.startsAt,
        endsAt: events.endsAt,
        endIsGuess: events.endIsGuess,
        doorsAt: events.doorsAt,
        status: events.status,
        holdTtlSeconds: events.holdTtlSeconds,
        maxTicketsPerHold: events.maxTicketsPerHold,
        maxTicketsPerPerson: events.maxTicketsPerPerson,
        salesOpenAt: events.salesOpenAt,
        salesEndAt: events.salesEndAt,
        waitingRoom: events.waitingRoom,
        onExplore: events.onExplore,
        publishedAt: events.publishedAt,
        createdAt: events.createdAt,
        explore: exploreColumns,
        stoppedBecause: events.stoppedBecause,
        cancelledAt: events.cancelledAt,
      })
      .from(events)
      .leftJoin(mediaFiles, isItsVideo)
      .where(inArray(events.id, ids))
      .orderBy(events.startsAt, events.id);
    const types = await tx
      .select({
        eventId: ticketTypes.eventId,
        id: ticketTypes.id,
        name: ticketTypes.name,
        priceMinor: ticketTypes.priceMinor,
        currency: ticketTypes.currency,
      })
      .from(ticketTypes)
      .where(inArray(ticketTypes.eventId, ids))
      .orderBy(ticketTypes.id);
    const batches = await tx
      .select({
        ticketTypeId: ticketBatches.ticketTypeId,
        name: ticketBatches.name,
        priceMinor: ticketBatches.priceMinor,
        opensAt: ticketBatches.opensAt,
        endsAt: ticketBatches.endsAt,
        quantity: ticketBatches.quantity,
      })
      .from(ticketBatches)
      .where(inArray(ticketBatches.eventId, ids))
      .orderBy(ticketBatches.ticketTypeId, ticketBatches.position);
    const sections = await tx
      .select({
        eventId: eventSections.eventId,
        sectionId: eventSections.sectionId,
        ticketTypeId: eventSections.ticketTypeId,
        places: eventSections.places,
      })
      .from(eventSections)
      .where(inArray(eventSections.eventId, ids))
      .orderBy(eventSections.sectionId);
    const peopleIn = await peopleOf(tx, this.storage, ids);
    const batchesOf = Map.groupBy(batches, ({ ticketTypeId }) => ticketTypeId);
    const typesOf = Map.groupBy(types, ({ eventId }) => eventId);
    const sectionsOf = Map.groupBy(sections, ({ eventId }) => eventId);

    return found.map(
      ({
        explore,
        stoppedBecause,
        cancelledAt,
        seriesId,
        isPass,
        visit,
        video: shown,
        ...ours
      }) => {
        const video = this.storage.shownVideo(shown);
        const priced = sectionsOf.get(ours.id) ?? [];
        const sectionLimits = priced.flatMap(({ sectionId, places }) =>
          places === null ? [] : [{ sectionId, places }],
        );
        const setup = {
          ...ours,
          poster: this.storage.picture(ours.poster),
          ticketTypes: (typesOf.get(ours.id) ?? []).map(({ eventId: _eventId, ...type }) => ({
            ...type,
            sectionIds: priced
              .filter((link) => link.ticketTypeId === type.id)
              .map((link) => link.sectionId),
            batches: (batchesOf.get(type.id) ?? []).map(
              ({ ticketTypeId: _ticketTypeId, ...batch }) => batch,
            ),
          })),
        };
        // What Kataar decides meanwhile is no change of the event, and neither is one more date. A cancelled event cannot be changed. So they are not in its version
        const people = peopleIn(ours.id);
        const named = people.performers.length + people.sponsors.length > 0;
        // An event that says none of it keeps the version it had before there were these questions. False is an answer
        const isAnswered = Object.values(visit).some(
          (answer) => answer !== null && !(Array.isArray(answer) && answer.length === 0),
        );
        const said = {
          ...setup,
          ...(sectionLimits.length > 0 && { sectionLimits }),
          ...(video && { video }),
          ...(named && people),
          ...(isAnswered && visit),
        };
        return {
          ...setup,
          video,
          ...visit,
          ...people,
          sectionLimits,
          seriesId,
          isPass,
          explore,
          stoppedBecause,
          cancelledAt,
          version: createHash('sha256')
            .update(JSON.stringify(said, withoutNoBatches))
            .digest('base64url'),
        };
      },
    );
  }
}

/** The same for a ticket type with one price, which is inside of `ticketTypes`. */
const withoutNoBatches = (key: string, value: unknown) =>
  key === 'batches' && Array.isArray(value) && value.length === 0 ? undefined : value;
