import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNotNull, or } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  type AuditAction,
  cityNamed,
  endOf,
  EVENT_ERROR,
  EVENT_STATUS,
  type EventType,
} from '@kataar/shared';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND, type OwnersMailKind } from '@/common/constants/mails.js';
import { stillSelling } from '@/common/db/event-times.js';
import { events, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import { onOneLine } from '@/common/mail/on-one-line.js';
import { queueMail, queueMailToHolders } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { normalizeName } from '@/modules/catalog/domain/event-people.js';
import { classify } from '@/modules/catalog/domain/event-kind.js';
import { lockSeries } from '@/modules/catalog/repositories/series.js';
import { PeopleService } from '@/modules/catalog/services/people.service.js';
import type { EventRow } from '@/modules/catalog/types/services.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';
import { VideosService } from '@/modules/media/services/videos.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';

/**
 * What only Kataar does with an organizer's event, and with its whole series: otherwise the next Saturday takes the place of the one that
 * was taken off. Dates that are over too, because a new date is a copy of any of them. There is no route to any of it: the operator's commands call this (`src/operator`).
 * Each is written down in the organizer's own Activity, and said again it changes nothing.
 */
@Injectable()
export class ModerationService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly rooms: RoomsService,
    private readonly pictures: PicturesService,
    private readonly videos: VideosService,
    private readonly people: PeopleService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** When in doubt. The event keeps its page and its sales. */
  async takeOffExplore(eventId: string, reason: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.takenOffBecause === reason) {
        return null;
      }
      const change = { takenOffBecause: reason };
      await this.updateAndRecord(tx, event, change, AUDIT_ACTION.EVENT_TAKEN_OFF_EXPLORE, {
        reason,
      });
      return MAIL_KIND.EVENT_TAKEN_OFF;
    });
  }

  async putBackOnExplore(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.takenOffBecause === null) {
        return null;
      }
      const change = { takenOffBecause: null };
      await this.updateAndRecord(tx, event, change, AUDIT_ACTION.EVENT_BACK_ON_EXPLORE);
      return MAIL_KIND.EVENT_BACK_ON;
    });
  }

  /** When it looks fake. Nobody can buy, its money stays here, and tickets that were sold stay as they are. */
  async stopSales(eventId: string, reason: string): Promise<void> {
    const eventsOfSeries = await this.applyToSeries(eventId, async (tx, event) => {
      // A draft has no sales, and cannot go on sale while another event is stopped
      const isDraft = event.status === EVENT_STATUS.DRAFT;
      // Whoever was there on an earlier date has nothing to fear
      const isOtherAndOver = event.id !== eventId && endOf(event) <= this.clock.now();
      if (event.stoppedBecause === reason || isDraft || isOtherAndOver) {
        return null;
      }
      const change = {
        stoppedBecause: reason,
        statusBeforeStop: event.statusBeforeStop ?? event.status,
        status: EVENT_STATUS.CLOSED,
      };
      await this.updateAndRecord(tx, event, change, AUDIT_ACTION.EVENT_SALES_STOPPED, { reason });
      // Whoever has heard of the stop need not hear that its reason was put in other words
      if (event.stoppedBecause === null) {
        await this.tellHolders(tx, event, MAIL_KIND.HOLDER_STOPPED);
      }
      return MAIL_KIND.EVENT_STOPPED;
    });
    await this.refreshRooms(eventsOfSeries);
  }

  /** Everything is in order after all. Sales are as they were before: an organizer who had closed them finds them closed. */
  async liftStop(eventId: string): Promise<void> {
    const eventsOfSeries = await this.applyToSeries(eventId, async (tx, event) => {
      if (event.statusBeforeStop === null) {
        return null;
      }
      const change = {
        stoppedBecause: null,
        statusBeforeStop: null,
        status: event.statusBeforeStop,
      };
      await this.updateAndRecord(tx, event, change, AUDIT_ACTION.EVENT_STOP_LIFTED);
      await this.tellHolders(tx, event, MAIL_KIND.HOLDER_GOES_AHEAD);
      return MAIL_KIND.EVENT_OPEN_AGAIN;
    });
    await this.refreshRooms(eventsOfSeries);
  }

  /** The drawn poster again. */
  async takeDownPoster(eventId: string): Promise<void> {
    await this.applyToEvent(eventId, async (tx, { orgId, posterId }) => {
      if (posterId !== null) {
        await this.takeDownPicture(tx, orgId, posterId);
      }
    });
  }

  /** The same for the picture of somebody on stage, or of a sponsor. `nameOrId`: of the entry, since letters of another script can look the same. */
  async takeDownPersonPicture(eventId: string, nameOrId: string): Promise<void> {
    await this.applyToEvent(eventId, async (tx, { orgId }) => {
      const people = await this.people.findWithPicture(tx, eventId);
      const matching = people.filter(
        ({ id, name }) =>
          id === nameOrId.toLowerCase() || normalizeName(name) === normalizeName(nameOrId),
      );
      if (matching.length === 0) {
        throw new NotFoundException(explainWhoHasPicture(people));
      }
      for (const pictureId of new Set(matching.map((person) => person.pictureId))) {
        await this.takeDownPicture(tx, orgId, pictureId);
      }
    });
  }

  /** The same for its video. Greetings of performers are taken down one by one (`GreetingsService.takeDown`). */
  async takeDownVideo(eventId: string): Promise<void> {
    await this.applyToEvent(eventId, async (tx, { orgId, videoId }) => {
      if (videoId === null) {
        return;
      }
      await this.videos.takeDown(tx, orgId, videoId);
      const change = { videoId: null, videoWords: null };
      for (const event of await tx.select().from(events).where(eq(events.videoId, videoId))) {
        await this.updateAndRecord(tx, event, change, AUDIT_ACTION.EVENT_VIDEO_CHANGED, {
          videoId: null,
          videoBefore: videoId,
        });
      }
    });
  }

  /** To another type, and so to another category. */
  async changeType(eventId: string, type: EventType): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.type === type) {
        return null;
      }
      const change = classify({ type });
      await this.updateAndRecord(tx, event, change, AUDIT_ACTION.EVENT_TYPE_CHANGED, {
        typeBefore: event.type,
        suggestedTypeBefore: event.suggestedType,
      });
      return MAIL_KIND.EVENT_MOVED;
    });
  }

  /** Onto the shelf "Picked by Kataar", with every date that is published. Said again, also those that were added since. `/explore/how` promises that no organizer stands there twice for one city, so a second one has to wait. */
  async pick(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      const isPicked = event.pickedAt !== null;
      const canBePicked = event.status !== EVENT_STATUS.DRAFT && event.cancelledAt === null;
      if (!isPicked && canBePicked) {
        await this.assertOnlyPickInCity(tx, event);
        const change = { pickedAt: this.clock.now() };
        await this.updateAndRecord(tx, event, change, AUDIT_ACTION.EVENT_PICKED);
      }
      return null;
    });
  }

  async unpick(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.pickedAt !== null) {
        await this.updateAndRecord(tx, event, { pickedAt: null }, AUDIT_ACTION.EVENT_UNPICKED);
      }
      return null;
    });
  }

  private async assertOnlyPickInCity(tx: Tx, event: EventRow): Promise<void> {
    const eventAndPicked = await tx
      .select({ id: events.id, name: events.name, seriesId: events.seriesId, city: venues.city })
      .from(events)
      .innerJoin(venues, eq(venues.id, events.venueId))
      .where(
        or(
          eq(events.id, event.id),
          and(isNotNull(events.pickedAt), stillSelling(this.clock.now())),
        ),
      );
    const city = normalizeCity(eventAndPicked.find(({ id }) => id === event.id)?.city);
    const otherPick = eventAndPicked.find((picked) => {
      const isSameSeries = (picked.seriesId ?? picked.id) === (event.seriesId ?? event.id);
      return !isSameSeries && normalizeCity(picked.city) === city;
    });
    if (otherPick) {
      throw new ConflictError(
        EVENT_ERROR.ORGANIZER_IS_PICKED,
        `"${onOneLine(otherPick).name}" (${otherPick.id}) of the same organizer is picked in this city already. Take it off first, or wait until it is over`,
      );
    }
  }

  /** For what everything with a picture or video loses at once: then the event that was named is enough. */
  private async applyToEvent(
    eventId: string,
    act: (tx: Tx, event: EventRow) => Promise<void>,
  ): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.id === eventId) {
        await act(tx, event);
      }
      return null;
    });
  }

  /**
   * Finds the published event in whichever organization has it, and decides about each date of its series. Answers all of them.
   * `decide` answers what the organizer has to hear, or null. They hear it once: about the event that was named, or when that
   * one is cancelled, about another one that still takes place.
   */
  private async applyToSeries(
    eventId: string,
    decide: (tx: Tx, event: EventRow) => Promise<OwnersMailKind | null>,
  ): Promise<EventRow[]> {
    const { orgId, seriesId } = await this.findPublished(eventId);
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const eventsOfSeries = await lockEvents(tx, eventId, seriesId);
      const mails: { kind: OwnersMailKind; orgId: string; eventId: string }[] = [];
      for (const event of eventsOfSeries) {
        const kind = await decide(tx, event);
        if (kind && event.cancelledAt === null) {
          mails.push({ kind, orgId: event.orgId, eventId: event.id });
        }
      }
      const isNamedCancelled = eventsOfSeries.some(
        ({ id, cancelledAt }) => id === eventId && cancelledAt !== null,
      );
      // The last is a date, unless only passes are left
      const mail = isNamedCancelled
        ? mails.at(-1)
        : mails.find((candidate) => candidate.eventId === eventId);
      if (mail) {
        await queueMail(tx, this.clock.now(), mail);
      }
      return eventsOfSeries;
    });
  }

  private async findPublished(
    eventId: string,
  ): Promise<{ orgId: string; seriesId: string | null }> {
    const [event] = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ orgId: events.orgId, seriesId: events.seriesId })
        .from(events)
        .where(eq(events.id, eventId)),
    );
    if (!event) {
      throw new NotFoundException('No published event has this id');
    }
    return event;
  }

  /** From every event of the organization, as a poster and next to a name. Its organizer cannot choose it another time. */
  private async takeDownPicture(tx: Tx, orgId: string, pictureId: string): Promise<void> {
    // First, so that nobody can choose it between the two
    await this.pictures.takeDown(tx, orgId, pictureId);
    const metadata = { pictureId: null, pictureBefore: pictureId };
    const withoutPoster = { posterId: null, posterWidth: null, posterHeight: null };
    for (const event of await tx.select().from(events).where(eq(events.posterId, pictureId))) {
      await this.updateAndRecord(
        tx,
        event,
        withoutPoster,
        AUDIT_ACTION.EVENT_POSTER_CHANGED,
        metadata,
      );
    }
    for (const eventId of await this.people.removePicture(tx, pictureId)) {
      await this.record(tx, orgId, eventId, AUDIT_ACTION.EVENT_PEOPLE_CHANGED, metadata);
    }
  }

  /** Everybody with a ticket. Of a cancelled event they have been told, and have their money back. */
  private async tellHolders(
    tx: Tx,
    { id, orgId, cancelledAt }: EventRow,
    kind: typeof MAIL_KIND.HOLDER_STOPPED | typeof MAIL_KIND.HOLDER_GOES_AHEAD,
  ): Promise<void> {
    if (cancelledAt === null) {
      await queueMailToHolders(tx, this.clock.now(), { kind, orgId, eventId: id });
    }
  }

  private async refreshRooms(eventsOfSeries: EventRow[]): Promise<void> {
    for (const { id, orgId } of eventsOfSeries) {
      await this.rooms.refresh(orgId, id);
    }
  }

  private async updateAndRecord(
    tx: Tx,
    { id, orgId }: EventRow,
    change: Partial<EventRow>,
    action: AuditAction,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await tx.update(events).set(change).where(eq(events.id, id));
    await this.record(tx, orgId, id, action, metadata);
  }

  private record(
    tx: Tx,
    orgId: string,
    eventId: string,
    action: AuditAction,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(tx, orgId, {
      actor: { type: AUDIT_ACTOR_TYPE.SYSTEM },
      action,
      target: { type: AUDIT_TARGET_TYPE.EVENT, id: eventId },
      metadata,
    });
  }
}

/** Also waits for the bookings that are being written, so that a stop finds everybody who has tickets. Passes first (`passesFor`). */
const lockEvents = async (tx: Tx, eventId: string, seriesId: string | null) => {
  if (seriesId !== null) {
    await lockSeries(tx, seriesId);
  }
  return tx
    .select()
    .from(events)
    .where(seriesId === null ? eq(events.id, eventId) : eq(events.seriesId, seriesId))
    .orderBy(desc(events.isPass), events.id)
    .for('update');
};

/** One name for a city that is written in several ways. */
const normalizeCity = (city: string | null | undefined): string =>
  cityNamed(city ?? '')?.name ?? (city ?? '').toLowerCase();

const explainWhoHasPicture = (people: { id: string; name: string }[]): string => {
  if (people.length === 0) {
    return 'Nobody on this event has a picture';
  }
  const names = people.map(onOneLine).map(({ id, name }) => `${name} (${id})`);
  return `Nobody of this name has a picture on this event. These have one: ${names.join(', ')}`;
};
