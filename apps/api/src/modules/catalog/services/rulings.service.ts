import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt, or } from 'drizzle-orm';
import type { AuditAction, EventType } from '@kataar/shared';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import type { OwnersMailKind } from '@/common/constants/mails.js';
import type { Tx } from '@/common/db/db.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { queueMail, queueMailToHolders } from '@/common/mail/queue-mail.js';
import { classify } from '@/modules/catalog/domain/event-rules.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';

type Event = typeof events.$inferSelect;

/**
 * What only Kataar does with an organizer's event, and with the other dates of its series that are still to come: otherwise the next
 * Saturday takes the place of the one that was taken off. There is no route to any of it: the operator's commands call this (`src/operator`).
 * Each is written down in the organizer's own Activity, and said again it changes nothing.
 */
@Injectable()
export class RulingsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly rooms: RoomsService,
    private readonly pictures: PicturesService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** When in doubt. The event keeps its page and its sales. */
  async takeOff(eventId: string, reason: string): Promise<void> {
    await this.rule(eventId, async (tx, event) => {
      if (event.takenOffBecause === reason) return;
      await this.change(tx, event, { takenOffBecause: reason }, 'event.taken_off_explore', { reason });
      if (event.id === eventId) await this.mail(tx, event, 'event.taken_off');
    });
  }

  async putBack(eventId: string): Promise<void> {
    await this.rule(eventId, async (tx, event) => {
      if (event.takenOffBecause === null) return;
      await this.change(tx, event, { takenOffBecause: null }, 'event.back_on_explore');
      if (event.id === eventId) await this.mail(tx, event, 'event.back_on');
    });
  }

  /** When it looks fake. Nobody can buy, its money stays here, and tickets that were sold stay as they are. */
  async stop(eventId: string, reason: string): Promise<void> {
    const ruled = await this.rule(eventId, async (tx, event) => {
      // A draft has no sales, and cannot go on sale while another event is stopped
      if (event.stoppedBecause === reason || event.status === 'draft') return;
      await this.change(tx, event, { stoppedBecause: reason, statusBeforeStop: event.statusBeforeStop ?? event.status, status: 'closed' }, 'event.sales_stopped', { reason });
      if (event.id === eventId) await this.mail(tx, event, 'event.stopped');
      // Whoever has heard of the stop need not hear that its reason was put in other words
      if (event.stoppedBecause === null) await queueMailToHolders(tx, this.clock.now(), { kind: 'holder.stopped', orgId: event.orgId, eventId: event.id });
    });
    await this.refresh(ruled);
  }

  /** Everything is in order after all. Sales are as they were before: an organizer who had closed them finds them closed. */
  async lift(eventId: string): Promise<void> {
    const ruled = await this.rule(eventId, async (tx, event) => {
      if (event.statusBeforeStop === null) return;
      await this.change(tx, event, { stoppedBecause: null, statusBeforeStop: null, status: event.statusBeforeStop }, 'event.stop_lifted');
      if (event.id === eventId) await this.mail(tx, event, 'event.open_again');
      await queueMailToHolders(tx, this.clock.now(), { kind: 'holder.goes_ahead', orgId: event.orgId, eventId: event.id });
    });
    await this.refresh(ruled);
  }

  /** The drawn poster again, on every event that shows this picture. Its organizer cannot choose it another time. */
  async takePoster(eventId: string): Promise<void> {
    await this.rule(eventId, async (tx, { id, orgId, posterId }) => {
      // All events with this picture lose it, so the one that was named is enough
      if (posterId === null || id !== eventId) return;
      // First, so that nobody can choose it between the two
      await this.pictures.takeDown(tx, orgId, posterId);
      for (const event of await tx.select().from(events).where(eq(events.posterId, posterId))) {
        await this.change(tx, event, { posterId: null, posterWidth: null, posterHeight: null }, 'event.poster_changed', { pictureId: null, pictureBefore: posterId });
      }
    });
  }

  /** To another type, and so to another category. */
  async move(eventId: string, type: EventType): Promise<void> {
    await this.rule(eventId, async (tx, event) => {
      if (event.type === type) return;
      await this.change(tx, event, classify({ type }), 'event.type_changed', { typeBefore: event.type, suggestedTypeBefore: event.suggestedType });
      if (event.id === eventId) await this.mail(tx, event, 'event.moved');
    });
  }

  /** Finds the published event in whichever organization has it, and decides about each date of its series. Answers which they were. */
  private async rule(eventId: string, decide: (tx: Tx, event: Event) => Promise<void>): Promise<Pick<Event, 'id' | 'orgId'>[]> {
    const [found] = await this.tenantDb.asPublic((tx) => tx.select({ orgId: events.orgId, seriesId: events.seriesId }).from(events).where(eq(events.id, eventId)));
    if (!found) throw new NotFoundException('No published event has this id');
    const others = found.seriesId === null ? undefined : and(eq(events.seriesId, found.seriesId), gt(events.startsAt, this.clock.now()));
    return this.tenantDb.withTenant(found.orgId, async (tx) => {
      // Also waits for the bookings that are being written, so that a stop finds everybody who has tickets
      const theirs = await tx.select().from(events).where(or(eq(events.id, eventId), others)).orderBy(events.id).for('update');
      for (const event of theirs) await decide(tx, event);
      return theirs;
    });
  }

  private async refresh(ruled: Pick<Event, 'id' | 'orgId'>[]): Promise<void> {
    for (const { id, orgId } of ruled) await this.rooms.refresh(orgId, id);
  }

  private async change(tx: Tx, { id, orgId }: Event, change: Partial<Event>, action: AuditAction, metadata?: Record<string, unknown>): Promise<void> {
    await tx.update(events).set(change).where(eq(events.id, id));
    await this.audit.record(tx, orgId, { actor: { type: 'system' }, action, target: { type: 'event', id }, metadata });
  }

  private mail(tx: Tx, { id, orgId }: Event, kind: OwnersMailKind): Promise<void> {
    return queueMail(tx, this.clock.now(), { kind, orgId, eventId: id });
  }
}
