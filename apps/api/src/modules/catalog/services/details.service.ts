import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import { addMilliseconds, differenceInMilliseconds } from 'date-fns';
import { eq } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  EVENT_STATUS,
  type EventSetup,
  PERMISSION,
  type Visit,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { events } from '@/common/db/schema/index.js';
import { isSameMoment } from '@/common/helpers/dates.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { classify, toAgeColumns } from '@/modules/catalog/domain/event-kind.js';
import {
  assertCanChangeEnd,
  assertTimesFit,
  canChangeEnd,
} from '@/modules/catalog/domain/event-times.js';
import { isSameTimeOfDay } from '@/modules/catalog/domain/series.js';
import type {
  ChangeEndDto,
  ChangeRulesDto,
  ChangeTypeDto,
} from '@/modules/catalog/dto/change-event.dto.js';
import { definedVisitFields, type VisitDto } from '@/modules/catalog/dto/visit.dto.js';
import { PostersService } from '@/modules/catalog/services/posters.service.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { WhichDates } from '@/modules/catalog/types/services.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';

/** What is said about an event at any time, also while it sells: nobody bought a ticket at a wording. */
@Injectable()
export class DetailsService {
  constructor(
    private readonly setups: SetupsService,
    private readonly posters: PostersService,
    private readonly checks: ChecksService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async changeDescription(
    principal: Principal,
    eventId: string,
    description: string | null,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, { id }) => {
        await tx.update(events).set({ description }).where(eq(events.id, id));
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_DESCRIPTION_CHANGED, id);
      },
    );
    return setup;
  }

  async changeType(
    principal: Principal,
    eventId: string,
    input: ChangeTypeDto,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const kind = classify(input);
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, { id }) => {
        await tx.update(events).set(kind).where(eq(events.id, id));
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_TYPE_CHANGED, id);
      },
    );
    return setup;
  }

  async changeRules(
    principal: Principal,
    eventId: string,
    { languages, terms, minAge: sentMinAge, allAges: sentAllAges }: ChangeRulesDto,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const age = toAgeColumns({ minAge: sentMinAge, allAges: sentAllAges });
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, before) => {
        const { minAge } = age;
        // Software that does not know of `allAges` leaves it out, and that is no wish to take back what somebody has said
        const keepsAllAges = sentAllAges === undefined && minAge === null;
        const allAges = keepsAllAges ? before.allAges : age.allAges;
        await tx
          .update(events)
          .set({ minAge, allAges, languages, terms })
          .where(eq(events.id, before.id));
        // Somebody may have bought under the old ones, so what they were stays on record
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_RULES_CHANGED, before.id, {
          minAge,
          minAgeBefore: before.minAge,
          allAges,
          allAgesBefore: before.allAges,
          languagesBefore: before.languages,
          termsBefore: before.terms,
        });
      },
    );
    return setup;
  }

  /** Only what differs is changed and written down: somebody may have bought when it said something else. */
  async changeVisit(
    principal: Principal,
    eventId: string,
    input: VisitDto,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const sentFields = Object.entries(definedVisitFields(input)) as [keyof Visit, unknown][];
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, before) => {
        const changedFields = sentFields.filter(
          ([field, value]) => !isDeepStrictEqual(value, before[field]),
        );
        if (changedFields.length === 0) {
          return;
        }
        const change = Object.fromEntries(changedFields);
        await tx.update(events).set(change).where(eq(events.id, before.id));
        const beforeAndAfter = changedFields.flatMap(([field, value]) => [
          [field, value],
          [`${field}Before`, before[field]],
        ]);
        await this.setups.record(
          tx,
          principal,
          AUDIT_ACTION.EVENT_VISIT_CHANGED,
          before.id,
          Object.fromEntries(beforeAndAfter),
        );
      },
    );
    return setup;
  }

  async changePoster(
    principal: Principal,
    eventId: string,
    pictureId: string | null,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, { id }) => {
        const pictureBefore = await this.posters.replace(tx, principal.orgId, id, pictureId);
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_POSTER_CHANGED, id, {
          pictureId,
          pictureBefore,
        });
      },
    );
    return setup;
  }

  /** Nobody bought a ticket because of the list it stood in. */
  async changeExplore(
    principal: Principal,
    eventId: string,
    onExplore: boolean,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      async (tx, event) => {
        if (event.onExplore === onExplore) {
          return;
        }
        await tx.update(events).set({ onExplore }).where(eq(events.id, event.id));
        if (onExplore && event.status !== EVENT_STATUS.DRAFT) {
          await this.checks.requestCheck(tx, principal.orgId, event.id);
        }
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_EXPLORE_CHANGED, event.id, {
          onExplore,
        });
      },
    );
    return setup;
  }

  /** Once. Dates that begin at the same time of day last as long, unless theirs was said before. */
  async changeEnd(
    principal: Principal,
    eventId: string,
    input: ChangeEndDto,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const now = this.clock.now();
    let durationMs: number | undefined;
    const { setup } = await this.setups.changeEventAndSeries(
      principal,
      eventId,
      scope,
      (tx, date) => {
        // The event itself comes first, and the other dates last as long as it does
        durationMs ??= differenceInMilliseconds(input.endsAt, date.startsAt);
        return this.setEnd(tx, principal, date, addMilliseconds(date.startsAt, durationMs), now);
      },
      (other, event) => isSameTimeOfDay(other, event) && canChangeEnd(other, now),
    );
    return setup;
  }

  private async setEnd(
    tx: Tx,
    principal: Principal,
    event: EventSetup,
    endsAt: Date,
    now: Date,
  ): Promise<void> {
    const isSameEnd = isSameMoment(event.endsAt, endsAt);
    if (isSameEnd && !event.endIsGuess) {
      return;
    }
    if (!isSameEnd) {
      assertCanChangeEnd(event, now);
    }
    const sellsUntilEnd = event.salesEndAt !== null && isSameMoment(event.salesEndAt, event.endsAt);
    const salesEndAt = sellsUntilEnd ? endsAt : event.salesEndAt;
    const times = { ...event, endsAt, salesEndAt };
    assertTimesFit(times);
    await this.setups.assertBatchesFitSalesEnd(tx, event, times);
    await tx
      .update(events)
      .set({ endsAt, salesEndAt, endIsGuess: false })
      .where(eq(events.id, event.id));
    await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_END_SAID, event.id, {
      endsAt,
      endsAtBefore: event.endsAt,
      salesEndAt,
      salesEndAtBefore: event.salesEndAt,
    });
  }
}
