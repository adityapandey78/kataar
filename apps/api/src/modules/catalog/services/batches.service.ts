import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AUDIT_ACTION, type EventSetup, PERMISSION, salesEndOf } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { ticketTypes } from '@/common/db/schema/index.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  assertEndsAreAhead,
  assertPlacesLeftForLastBatch,
  findTypeInBatches,
  validateBatches,
} from '@/modules/catalog/domain/batches.js';
import { assertIsLatestVersion, assertPublished } from '@/modules/catalog/domain/event-state.js';
import type { ChangeBatchesDto } from '@/modules/catalog/dto/change-event.dto.js';
import { toBatches } from '@/modules/catalog/helpers/event-columns.js';
import { findVenue } from '@/modules/catalog/repositories/venues.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { SalesTimes } from '@/modules/catalog/types/domain.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { changeBatches } from '@/modules/inventory/services/set-batches.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';

const END_OF_TIME = new Date(8.64e15);

/** The batches of an event that is on sale. Those of a draft are changed with the draft. */
@Injectable()
export class BatchesService {
  constructor(
    private readonly setups: SetupsService,
    private readonly rooms: RoomsService,
    private readonly holds: HoldsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // ponytail: one date at a time. On other dates of a series other batches may have opened, so "the same for all" needs a word for each
  // date that it does not fit. Add it when an organizer with many dates asks.
  async change(
    principal: Principal,
    eventId: string,
    input: ChangeBatchesDto,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { orgId } = principal;
    // Or a hold that ran out would still count as somebody with tickets
    await this.holds.reclaimAllExpiredHolds(orgId, eventId);
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      undefined,
      (tx, event) => this.changeInTransaction(tx, principal, event, input),
    );
    await this.rooms.refresh(orgId, eventId);
    return setup;
  }

  private async changeInTransaction(
    tx: Tx,
    principal: Principal,
    event: EventSetup,
    input: ChangeBatchesDto,
  ): Promise<void> {
    assertPublished(event.status);
    assertIsLatestVersion(event.version, input.version);
    const type = findTypeInBatches(event.ticketTypes, input.ticketType);
    const { sections } = await findVenue(tx, event.venueId);
    const now = this.clock.now();
    const batches = toBatches(
      input.batches.map((batch) =>
        batch.endsNow ? { ...batch, endsAt: now.toISOString() } : batch,
      ),
    );
    const { priceMinor } = batches.at(-1)!;

    await changeBatches(
      tx,
      { orgId: principal.orgId, eventId: event.id, ticketTypeId: type.id },
      batches,
      { salesOpenAt: event.salesOpenAt, now },
      (changes) => {
        const endNow = input.batches.map(({ endsNow = false }) => endsNow);
        assertEndsAreAhead(batches, { changes, endNow, now });
        validateBatches({ ...type, priceMinor }, batches, salesTimesOf(event, now), changes);
        assertPlacesLeftForLastBatch(type, batches, sections, event.sectionLimits);
      },
    );
    await tx.update(ticketTypes).set({ priceMinor }).where(eq(ticketTypes.id, type.id));
    await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_BATCHES_CHANGED, event.id, {
      ticketType: type.name,
      before: type.batches,
      after: batches,
    });
  }
}

/** Once online sales are over, nothing has to fit before their end: a later date may open them again. */
const salesTimesOf = (event: EventSetup, now: Date): SalesTimes => {
  const salesEndAt = salesEndOf(event);
  return {
    opensAt: event.salesOpenAt ?? new Date(0),
    endsAt: salesEndAt > now ? salesEndAt : END_OF_TIME,
  };
};
