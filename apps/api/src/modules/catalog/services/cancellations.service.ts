import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  EVENT_ERROR,
  EVENT_STATUS,
  type EventSetup,
  PERMISSION,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { otherEventsOfSeries, passesFor } from '@/common/db/events-of-series.js';
import { setShortLockTimeout } from '@/common/db/lock-timeout.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { queueMailToHolders } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { assertNotOver, assertPublished } from '@/modules/catalog/domain/event-state.js';
import { assertPassIsCancelledFirst, findLastToEnd } from '@/modules/catalog/domain/series.js';
import { assertIsPerson } from '@/modules/catalog/helpers/person-only.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import { EventRefundsService } from '@/modules/checkout/services/event-refunds.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';

/** Calls an event off for good: a single one, or one date of a series while the others go on selling. */
@Injectable()
export class CancellationsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly rooms: RoomsService,
    private readonly refunds: EventRefundsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Ends its sales now, and gives every order back in the background. Asked again, it only makes sure that this is under way. */
  async cancel(principal: Principal, eventId: string): Promise<EventSetup> {
    assertIsPerson(
      principal,
      EVENT_ERROR.CANCEL_NEEDS_PERSON,
      'An API key cannot cancel an event. Someone on the team has to sign in and do it.',
    );
    // It ends an event and sends money back, so it takes both: today that is an owner or an admin
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    assertCan(principal, PERMISSION.ORDER_REFUND);
    const { orgId } = principal;
    const setup = await this.tenantDb.withTenant(orgId, async (tx) => {
      // The series too: of two people who cancel its last two dates, the second has to see what the first did. It does not wait for the
      // buyers of this event: a booking that is being written right now is found by the refunds, which do wait for it
      const { event } = await this.setups.lock(tx, eventId);
      if (event.cancelledAt === null) {
        await this.markCancelled(tx, principal, event);
      }
      return this.setups.find(tx, eventId);
    });
    // The money first: nothing else that can fail may stand between the two
    await this.refunds.start({ orgId, eventId, actor: auditActorFor(principal) });
    await this.rooms.refresh(orgId, eventId);
    return setup;
  }

  private async markCancelled(tx: Tx, principal: Principal, event: EventSetup): Promise<void> {
    const now = this.clock.now();
    const othersOfSeries = await otherEventsOfSeries(tx, event);
    assertPublished(event.status);
    assertNotOver(event.isPass ? findLastToEnd([event, ...othersOfSeries]) : event, now);
    if (!event.isPass) {
      assertPassIsCancelledFirst(othersOfSeries);
    }
    // Kataar may have stopped it, and lifting the stop must not open its sales again
    const statusBeforeStop = sql`case when ${events.statusBeforeStop} is not null then 'closed'::event_status end`;
    await tx
      .update(events)
      .set({ status: EVENT_STATUS.CLOSED, cancelledAt: now, statusBeforeStop })
      .where(eq(events.id, event.id));
    await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_CANCELLED, event.id);
    if (!event.isPass) {
      await this.tellPassHolders(tx, principal.orgId, event, now);
    }
  }

  /** Nobody else tells the buyers of a pass for all dates, so this waits for its orders that are being written. Whoever has a ticket for this date hears of it with their money. */
  private async tellPassHolders(
    tx: Tx,
    orgId: string,
    event: EventSetup,
    now: Date,
  ): Promise<void> {
    await setShortLockTimeout(tx);
    await queueMailToHolders(tx, now, {
      kind: MAIL_KIND.HOLDER_DATE_CANCELLED,
      orgId,
      eventId: event.id,
      buyersOf: await passesFor(tx, event),
    });
  }
}
