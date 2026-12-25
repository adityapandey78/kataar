import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  BATCH_ERROR,
  type EventSetup,
  PERMISSION,
  salesEndOf,
  type TicketBatch,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { ticketTypes } from '@/common/db/schema/index.js';
import { DomainError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  assertEndsToCome,
  assertFewerThanPlaces,
  validateBatches,
} from '@/modules/catalog/domain/batches.js';
import { assertPublished, assertUnchanged } from '@/modules/catalog/domain/event-rules.js';
import type { ChangeBatchesDto } from '@/modules/catalog/dto/change-event.dto.js';
import type { BatchDto } from '@/modules/catalog/dto/create-event.dto.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import { findVenue } from '@/modules/catalog/services/venues.service.js';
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
    const { setup } = await this.setups.changeDates(
      principal,
      eventId,
      undefined,
      async (tx, event) => {
        assertPublished(event.status);
        assertUnchanged(event.version, input.version);
        const type = event.ticketTypes.find(({ name }) => name === input.ticketType);
        if (!type) {
          throw new DomainError(
            BATCH_ERROR.UNKNOWN_TICKET_TYPE,
            `This event has no ticket called "${input.ticketType}".`,
          );
        }
        if (type.batches.length === 0) {
          throw new DomainError(
            BATCH_ERROR.ONE_PRICE,
            `"${type.name}" is on sale at one price, and that cannot change any more.`,
          );
        }
        const { sections } = await findVenue(tx, event.venueId);
        const now = this.clock.now();
        const batches = batchesFrom(
          input.batches.map((batch) =>
            batch.endsNow ? { ...batch, endsAt: now.toISOString() } : batch,
          ),
        );
        const { priceMinor } = batches.at(-1)!;
        const salesEndAt = salesEndOf(event);
        await changeBatches(
          tx,
          { orgId, eventId, ticketTypeId: type.id },
          batches,
          { salesOpenAt: event.salesOpenAt, now },
          (changes) => {
            assertEndsToCome(batches, {
              changes,
              endNow: input.batches.map(({ endsNow = false }) => endsNow),
              now,
            });
            // Once online sales are over, nothing has to fit before their end: a later date may open them again
            validateBatches(
              { ...type, priceMinor },
              batches,
              {
                opensAt: event.salesOpenAt ?? new Date(0),
                endsAt: salesEndAt > now ? salesEndAt : END_OF_TIME,
              },
              changes,
            );
            assertFewerThanPlaces(type, batches, sections, event.sectionLimits);
          },
        );
        await tx.update(ticketTypes).set({ priceMinor }).where(eq(ticketTypes.id, type.id));
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_BATCHES_CHANGED, eventId, {
          ticketType: type.name,
          before: type.batches,
          after: batches,
        });
      },
    );
    await this.rooms.refresh(orgId, eventId);
    return setup;
  }
}

/** As they were sent. Whoever sends back what the API answered sends null for what is not there. */
export const batchesFrom = (batches: BatchDto[] = []): TicketBatch[] =>
  batches.map(({ name, priceMinor, opensAt, endsAt, quantity = null }) => ({
    name,
    priceMinor,
    opensAt: opensAt ? new Date(opensAt) : null,
    endsAt: endsAt ? new Date(endsAt) : null,
    quantity,
  }));
