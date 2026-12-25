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
import { plain } from '@/common/mail/plain.js';
import { queueMail, queueMailToHolders } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { normalizeName } from '@/modules/catalog/domain/event-people.js';
import { classify } from '@/modules/catalog/domain/event-rules.js';
import { PeopleService } from '@/modules/catalog/services/people.service.js';
import { lockSeries } from '@/modules/catalog/services/setups.service.js';
import type { Event } from '@/modules/catalog/types/services.js';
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
  async takeOff(eventId: string, reason: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.takenOffBecause === reason) {
        return;
      }
      await this.change(
        tx,
        event,
        { takenOffBecause: reason },
        AUDIT_ACTION.EVENT_TAKEN_OFF_EXPLORE,
        {
          reason,
        },
      );
      return MAIL_KIND.EVENT_TAKEN_OFF;
    });
  }

  async putBack(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.takenOffBecause === null) {
        return;
      }
      await this.change(tx, event, { takenOffBecause: null }, AUDIT_ACTION.EVENT_BACK_ON_EXPLORE);
      return MAIL_KIND.EVENT_BACK_ON;
    });
  }

  /** When it looks fake. Nobody can buy, its money stays here, and tickets that were sold stay as they are. */
  async stop(eventId: string, reason: string): Promise<void> {
    const ruled = await this.applyToSeries(eventId, async (tx, event) => {
      // A draft has no sales, and cannot go on sale while another event is stopped. Whoever was there on an earlier date has nothing to fear
      if (
        event.stoppedBecause === reason ||
        event.status === EVENT_STATUS.DRAFT ||
        (event.id !== eventId && endOf(event) <= this.clock.now())
      ) {
        return;
      }
      await this.change(
        tx,
        event,
        {
          stoppedBecause: reason,
          statusBeforeStop: event.statusBeforeStop ?? event.status,
          status: EVENT_STATUS.CLOSED,
        },
        AUDIT_ACTION.EVENT_SALES_STOPPED,
        { reason },
      );
      // Whoever has heard of the stop need not hear that its reason was put in other words
      if (event.stoppedBecause === null && event.cancelledAt === null) {
        await queueMailToHolders(tx, this.clock.now(), {
          kind: MAIL_KIND.HOLDER_STOPPED,
          orgId: event.orgId,
          eventId: event.id,
        });
      }
      return MAIL_KIND.EVENT_STOPPED;
    });
    await this.refresh(ruled);
  }

  /** Everything is in order after all. Sales are as they were before: an organizer who had closed them finds them closed. */
  async lift(eventId: string): Promise<void> {
    const ruled = await this.applyToSeries(eventId, async (tx, event) => {
      if (event.statusBeforeStop === null) {
        return;
      }
      await this.change(
        tx,
        event,
        { stoppedBecause: null, statusBeforeStop: null, status: event.statusBeforeStop },
        AUDIT_ACTION.EVENT_STOP_LIFTED,
      );
      if (event.cancelledAt === null) {
        await queueMailToHolders(tx, this.clock.now(), {
          kind: MAIL_KIND.HOLDER_GOES_AHEAD,
          orgId: event.orgId,
          eventId: event.id,
        });
      }
      return MAIL_KIND.EVENT_OPEN_AGAIN;
    });
    await this.refresh(ruled);
  }

  /** The drawn poster again. */
  async takePoster(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, { id, orgId, posterId }) => {
      // Everything with this picture loses it, so the event that was named is enough
      if (posterId !== null && id === eventId) {
        await this.takeDown(tx, orgId, posterId);
      }
    });
  }

  /** The same for the picture of somebody on stage, or of a sponsor. `of`: their name, or the id of the entry, since letters of another script can look the same. */
  async takePicture(eventId: string, of: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, { id, orgId }) => {
      if (id !== eventId) {
        return;
      }
      const all = await this.people.withPicture(tx, eventId);
      const meant = all.filter(
        (one) => one.id === of.toLowerCase() || normalizeName(one.name) === normalizeName(of),
      );
      if (meant.length === 0) {
        throw new NotFoundException(
          all.length === 0
            ? 'Nobody on this event has a picture'
            : `Nobody of this name has a picture on this event. These have one: ${all
                .map(plain)
                .map((one) => `${one.name} (${one.id})`)
                .join(', ')}`,
        );
      }
      for (const pictureId of new Set(meant.map((one) => one.pictureId))) {
        await this.takeDown(tx, orgId, pictureId);
      }
    });
  }

  /** The same for its video. Greetings of performers are taken down one by one (`GreetingsService.takeDown`). */
  async takeVideo(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, { id, orgId, videoId }) => {
      if (videoId === null || id !== eventId) {
        return;
      }
      await this.videos.takeDown(tx, orgId, videoId);
      for (const event of await tx.select().from(events).where(eq(events.videoId, videoId))) {
        await this.change(
          tx,
          event,
          { videoId: null, videoWords: null },
          AUDIT_ACTION.EVENT_VIDEO_CHANGED,
          {
            videoId: null,
            videoBefore: videoId,
          },
        );
      }
    });
  }

  /** To another type, and so to another category. */
  async move(eventId: string, type: EventType): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.type === type) {
        return;
      }
      await this.change(tx, event, classify({ type }), AUDIT_ACTION.EVENT_TYPE_CHANGED, {
        typeBefore: event.type,
        suggestedTypeBefore: event.suggestedType,
      });
      return MAIL_KIND.EVENT_MOVED;
    });
  }

  /** Onto the shelf "Picked by Kataar", with every date that is published. Said again, also those that were added since. `/explore/how` promises that no organizer stands there twice for one city, so a second one has to wait. */
  async pick(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (
        event.pickedAt !== null ||
        event.cancelledAt !== null ||
        event.status === EVENT_STATUS.DRAFT
      ) {
        return;
      }
      await this.refuseSecondPick(tx, event);
      await this.change(tx, event, { pickedAt: this.clock.now() }, AUDIT_ACTION.EVENT_PICKED);
    });
  }

  async unpick(eventId: string): Promise<void> {
    await this.applyToSeries(eventId, async (tx, event) => {
      if (event.pickedAt !== null) {
        await this.change(tx, event, { pickedAt: null }, AUDIT_ACTION.EVENT_UNPICKED);
      }
    });
  }

  private async refuseSecondPick(tx: Tx, event: Event): Promise<void> {
    const rows = await tx
      .select({ id: events.id, name: events.name, seriesId: events.seriesId, city: venues.city })
      .from(events)
      .innerJoin(venues, eq(venues.id, events.venueId))
      .where(
        or(
          eq(events.id, event.id),
          and(isNotNull(events.pickedAt), stillSelling(this.clock.now())),
        ),
      );
    const placeOf = (id: string) => {
      const city = rows.find((row) => row.id === id)?.city ?? '';
      return cityNamed(city)?.name ?? city.toLowerCase();
    };
    const other = rows.find(
      (row) =>
        (row.seriesId ?? row.id) !== (event.seriesId ?? event.id) &&
        placeOf(row.id) === placeOf(event.id),
    );
    if (other) {
      throw new ConflictError(
        EVENT_ERROR.ORGANIZER_IS_PICKED,
        `"${plain(other).name}" (${other.id}) of the same organizer is picked in this city already. Take it off first, or wait until it is over`,
      );
    }
  }

  /**
   * Finds the published event in whichever organization has it, and decides about each date of its series. Answers which they were.
   * `decide` answers what the organizer has to hear, if it changed something. They hear it once: about the event that was named, or when that
   * one is cancelled, about another one that still takes place.
   */
  private async applyToSeries(
    eventId: string,
    decide: (tx: Tx, event: Event) => Promise<OwnersMailKind | void>,
  ): Promise<Pick<Event, 'id' | 'orgId'>[]> {
    const [found] = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ orgId: events.orgId, seriesId: events.seriesId })
        .from(events)
        .where(eq(events.id, eventId)),
    );
    if (!found) {
      throw new NotFoundException('No published event has this id');
    }
    const { orgId, seriesId } = found;
    return this.tenantDb.withTenant(orgId, async (tx) => {
      if (seriesId !== null) {
        await lockSeries(tx, seriesId);
      }
      // Also waits for the bookings that are being written, so that a stop finds everybody who has tickets. Passes first (`passesFor`)
      const theirs = await tx
        .select()
        .from(events)
        .where(seriesId === null ? eq(events.id, eventId) : eq(events.seriesId, seriesId))
        .orderBy(desc(events.isPass), events.id)
        .for('update');
      const isNamedOff = theirs.some(
        ({ id, cancelledAt }) => id === eventId && cancelledAt !== null,
      );
      const news: { kind: OwnersMailKind; orgId: string; eventId: string }[] = [];
      for (const event of theirs) {
        const kind = await decide(tx, event);
        if (kind && event.cancelledAt === null) {
          news.push({ kind, orgId: event.orgId, eventId: event.id });
        }
      }
      // The last is a date, unless only passes are left
      const told = isNamedOff ? news.at(-1) : news.find((one) => one.eventId === eventId);
      if (told) {
        await queueMail(tx, this.clock.now(), told);
      }
      return theirs;
    });
  }

  /** From every event of the organization, as a poster and next to a name. Its organizer cannot choose it another time. */
  private async takeDown(tx: Tx, orgId: string, pictureBefore: string): Promise<void> {
    // First, so that nobody can choose it between the two
    await this.pictures.takeDown(tx, orgId, pictureBefore);
    const metadata = { pictureId: null, pictureBefore };
    for (const event of await tx.select().from(events).where(eq(events.posterId, pictureBefore))) {
      await this.change(
        tx,
        event,
        { posterId: null, posterWidth: null, posterHeight: null },
        AUDIT_ACTION.EVENT_POSTER_CHANGED,
        metadata,
      );
    }
    for (const id of await this.people.withoutPicture(tx, pictureBefore)) {
      await this.record(tx, orgId, id, AUDIT_ACTION.EVENT_PEOPLE_CHANGED, metadata);
    }
  }

  private async refresh(ruled: Pick<Event, 'id' | 'orgId'>[]): Promise<void> {
    for (const { id, orgId } of ruled) {
      await this.rooms.refresh(orgId, id);
    }
  }

  private async change(
    tx: Tx,
    { id, orgId }: Event,
    change: Partial<Event>,
    action: AuditAction,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await tx.update(events).set(change).where(eq(events.id, id));
    await this.record(tx, orgId, id, action, metadata);
  }

  private record(
    tx: Tx,
    orgId: string,
    id: string,
    action: AuditAction,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(tx, orgId, {
      actor: { type: AUDIT_ACTOR_TYPE.SYSTEM },
      action,
      target: { type: AUDIT_TARGET_TYPE.EVENT, id },
      metadata,
    });
  }
}
