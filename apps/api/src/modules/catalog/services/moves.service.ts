import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  endOf,
  EVENT_ERROR,
  type EventSetup,
  MAX_MOVES_A_DAY,
  PERMISSION,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { oneRow } from '@/common/db/db.js';
import { passesFor } from '@/common/db/events-of-series.js';
import { setShortLockTimeout } from '@/common/db/lock-timeout.js';
import { eventMoves, events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { isSameMoment } from '@/common/helpers/dates.js';
import { queueMailToHolders } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { assertIsLatestVersion } from '@/modules/catalog/domain/event-state.js';
import { assertStillToCome, assertTimesFit } from '@/modules/catalog/domain/event-times.js';
import {
  assertCanMove,
  assertBuyersHearInTime,
  assertStartChanges,
  assertNotMovedTooOften,
  isSameDate,
  timesAfterMove,
  extendPassTimes,
} from '@/modules/catalog/domain/move.js';
import type { ChangeDateDto } from '@/modules/catalog/dto/change-event.dto.js';
import { assertIsPerson } from '@/modules/catalog/helpers/person-only.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { EventTimes, NewDate } from '@/modules/catalog/types/domain.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';

/** Gives an event that is on sale another date: a single one, or one date of a series while the others stay. */
@Injectable()
export class MovesService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly rooms: RoomsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Everybody with a ticket gets one mail for each move, and may give the ticket back. Sent again with the same date, it changes nothing. */
  async move(principal: Principal, eventId: string, input: ChangeDateDto): Promise<EventSetup> {
    assertIsPerson(
      principal,
      EVENT_ERROR.MOVE_NEEDS_PERSON,
      'An API key cannot move an event to another date. Someone on the team has to sign in and do it.',
    );
    // From then on every buyer can ask for their money, so it takes both, as cancelling does
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    assertCan(principal, PERMISSION.ORDER_REFUND);
    const { orgId } = principal;
    const { setup, changedIds } = await this.tenantDb.withTenant(orgId, (tx) =>
      this.moveInTransaction(tx, principal, eventId, input),
    );
    for (const id of changedIds) {
      await this.rooms.refresh(orgId, id);
    }
    return setup;
  }

  /** `changedIds`: the event, and the passes that reach further now. */
  private async moveInTransaction(
    tx: Tx,
    principal: Principal,
    eventId: string,
    input: ChangeDateDto,
  ): Promise<{ setup: EventSetup; changedIds: string[] }> {
    const { event } = await this.setups.lock(tx, eventId);
    await setShortLockTimeout(tx);
    const passIds = await passesFor(tx, event);
    // Also waits for places that are being held or booked: those before it are of the old date, and those after it see the new one
    await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for('update');
    const now = this.clock.now();
    const times = timesAfterMove(event, toNewDate(input), now);
    if (isSameDate(times, event)) {
      return { setup: event, changedIds: [eventId] };
    }

    await this.assertMayMove(tx, event, times, input.version, now);
    await tx
      .update(events)
      .set({ ...times, endIsGuess: event.endIsGuess && input.endsAt === undefined })
      .where(eq(events.id, eventId));
    await this.setups.assertSeriesDatesFit(tx, event.seriesId);
    await this.recordMoveAndTellHolders(tx, principal.orgId, event, passIds, now);
    await this.setups.record(
      tx,
      principal,
      AUDIT_ACTION.EVENT_DATE_CHANGED,
      eventId,
      timesAuditMetadata(times, event),
    );

    const changedIds = [eventId];
    for (const passId of passIds) {
      if (await this.extendPass(tx, principal, passId, times)) {
        changedIds.push(passId);
      }
    }
    return { setup: await this.setups.find(tx, eventId), changedIds };
  }

  private async assertMayMove(
    tx: Tx,
    event: EventSetup,
    times: EventTimes,
    seenVersion: string | undefined,
    now: Date,
  ): Promise<void> {
    assertCanMove(event, now);
    assertIsLatestVersion(event.version, seenVersion);
    assertStartChanges(event.startsAt, times.startsAt);
    // Sales may have ended by the new date. That is no reason not to move it
    assertStillToCome({ startsAt: times.startsAt, salesEndAt: null }, now);
    assertBuyersHearInTime(event.startsAt, times.startsAt, now);
    assertTimesFit(times);
    await this.setups.assertBatchesFitSalesEnd(tx, event, times);
    const latestMoves = await tx
      .select({ movedAt: eventMoves.movedAt })
      .from(eventMoves)
      .where(eq(eventMoves.eventId, event.id))
      .orderBy(desc(eventMoves.id))
      .limit(MAX_MOVES_A_DAY);
    assertNotMovedTooOften(latestMoves, now);
  }

  /** Holders of a pass for the event hear of it too. */
  private async recordMoveAndTellHolders(
    tx: Tx,
    orgId: string,
    before: EventSetup,
    passIds: string[],
    now: Date,
  ): Promise<void> {
    const eventId = before.id;
    const { id: moveId } = oneRow(
      await tx
        .insert(eventMoves)
        .values({
          orgId,
          eventId,
          startsAtBefore: before.startsAt,
          endsAtBefore: endOf(before),
          movedAt: now,
        })
        .returning({ id: eventMoves.id }),
    );
    await queueMailToHolders(tx, now, {
      kind: MAIL_KIND.HOLDER_MOVED,
      orgId,
      eventId,
      moveId,
      buyersOf: [eventId, ...passIds],
    });
  }

  /**
   * A pass reaches from the first date to the last: until then it lets people in, and after that it is paid out. It has no move of its own,
   * since its buyers can still come on every date. They hear of the one that has moved. False when it reaches the date already.
   */
  private async extendPass(
    tx: Tx,
    principal: Principal,
    passId: string,
    date: EventTimes,
  ): Promise<boolean> {
    const pass = await this.setups.find(tx, passId);
    const times = extendPassTimes(pass, date);
    if (isSameDate(times, pass)) {
      return false;
    }
    // From an earlier start on, its sales end sooner too
    await this.setups.assertBatchesFitSalesEnd(tx, pass, times);
    await tx
      .update(events)
      .set({
        ...times,
        endIsGuess: pass.endIsGuess && isSameMoment(times.endsAt, pass.endsAt),
      })
      .where(eq(events.id, passId));
    await this.setups.record(
      tx,
      principal,
      AUDIT_ACTION.EVENT_PASS_FOLLOWED,
      passId,
      timesAuditMetadata(times, pass),
    );
    return true;
  }
}

const toNewDate = ({ startsAt, endsAt, doorsAt }: ChangeDateDto): NewDate => ({
  startsAt: new Date(startsAt),
  endsAt: endsAt === undefined ? undefined : new Date(endsAt),
  doorsAt: doorsAt ? new Date(doorsAt) : (doorsAt as null | undefined),
});

/** For whoever asks later what buyers had been told. */
const timesAuditMetadata = (
  { startsAt, endsAt, doorsAt, salesEndAt }: EventTimes,
  before: EventTimes,
) => ({
  startsAt,
  startsAtBefore: before.startsAt,
  endsAt,
  endsAtBefore: before.endsAt,
  doorsAt,
  doorsAtBefore: before.doorsAt,
  salesEndAt,
  salesEndAtBefore: before.salesEndAt,
});
