import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { EventSetup } from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { waitBriefly } from '@/common/db/lock-wait.js';
import { events } from '@/common/db/schema/index.js';
import { besideIn, passesFor } from '@/common/db/series-beside.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { queueMailToHolders } from '@/common/mail/queue-mail.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { assertNotOver, assertPublished } from '@/modules/catalog/domain/event-rules.js';
import { assertPassGoesFirst, lastOf } from '@/modules/catalog/domain/series.js';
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
    // One call sends back all the money of an event and cannot be undone, so a key that has leaked must not be able to make it
    if (principal.kind === 'api_key') {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'event.cancel_needs_person',
        message: 'An API key cannot cancel an event. Someone on the team has to sign in and do it.',
      });
    }
    // It ends an event and sends money back, so it takes both: today that is an owner or an admin
    assertCan(principal, 'catalog.write');
    assertCan(principal, 'order.refund');
    const { orgId } = principal;
    const setup = await this.tenantDb.withTenant(orgId, async (tx) => {
      // The series too: of two people who cancel its last two dates, the second has to see what the first did. It does not wait for the
      // buyers of this event: a booking that is being written right now is found by the refunds, which do wait for it
      const { event } = await this.setups.lock(tx, eventId);
      if (event.cancelledAt === null) {
        const now = this.clock.now();
        const beside = await besideIn(tx, event);
        assertPublished(event.status);
        assertNotOver(event.isPass ? lastOf([event, ...beside]) : event, now);
        if (!event.isPass) {
          assertPassGoesFirst(beside);
        }
        // Kataar may have stopped it, and lifting the stop must not open its sales again
        const statusBeforeStop = sql`case when ${events.statusBeforeStop} is not null then 'closed'::event_status end`;
        await tx
          .update(events)
          .set({ status: 'closed', cancelledAt: now, statusBeforeStop })
          .where(eq(events.id, eventId));
        await this.setups.record(tx, principal, 'event.cancelled', eventId);
        if (!event.isPass) {
          // It does wait for orders of a pass for all dates, since nobody else tells their buyers. Whoever has a ticket for this date hears of it with their money
          await waitBriefly(tx);
          await queueMailToHolders(tx, now, {
            kind: 'holder.date_cancelled',
            orgId,
            eventId,
            buyersOf: await passesFor(tx, event),
          });
        }
      }
      return this.setups.find(tx, eventId);
    });
    // The money first: nothing else that can fail may stand between the two
    await this.refunds.start({ orgId, eventId, actor: auditActorFor(principal) });
    await this.rooms.refresh(orgId, eventId);
    return setup;
  }
}
