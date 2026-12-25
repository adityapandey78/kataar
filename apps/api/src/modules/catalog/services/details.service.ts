import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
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
import type { Clock } from '@/common/types/clock.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  agesOf,
  assertEndIsOpen,
  assertTimesFit,
  classify,
  isEndOpen,
} from '@/modules/catalog/domain/event-rules.js';
import { isSameTime } from '@/modules/catalog/domain/series.js';
import type {
  ChangeEndDto,
  ChangeRulesDto,
  ChangeTypeDto,
} from '@/modules/catalog/dto/change-event.dto.js';
import { saidIn, type VisitDto } from '@/modules/catalog/dto/visit.dto.js';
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

  async describe(
    principal: Principal,
    eventId: string,
    description: string | null,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup } = await this.setups.each(principal, eventId, which, async (tx, { id }) => {
      await tx.update(events).set({ description }).where(eq(events.id, id));
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_DESCRIPTION_CHANGED, id);
    });
    return setup;
  }

  async changeType(
    principal: Principal,
    eventId: string,
    input: ChangeTypeDto,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const kind = classify(input);
    const { setup } = await this.setups.each(principal, eventId, which, async (tx, { id }) => {
      await tx.update(events).set(kind).where(eq(events.id, id));
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_TYPE_CHANGED, id);
    });
    return setup;
  }

  async changeRules(
    principal: Principal,
    eventId: string,
    { languages, terms, ...age }: ChangeRulesDto,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const said = agesOf(age);
    const { setup } = await this.setups.each(principal, eventId, which, async (tx, before) => {
      const { minAge } = said;
      // Software that does not know of it leaves it out, and that is no wish to take back what somebody has said
      const allAges = age.allAges === undefined && minAge === null ? before.allAges : said.allAges;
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
    });
    return setup;
  }

  /** Only what differs is changed and written down: somebody may have bought when it said something else. */
  async changeVisit(
    principal: Principal,
    eventId: string,
    input: VisitDto,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const said = Object.entries(saidIn(input)) as [keyof Visit, unknown][];
    const { setup } = await this.setups.each(principal, eventId, which, async (tx, before) => {
      const changed = said.filter(([field, value]) => !isDeepStrictEqual(value, before[field]));
      if (changed.length === 0) {
        return;
      }
      await tx.update(events).set(Object.fromEntries(changed)).where(eq(events.id, before.id));
      await this.setups.record(
        tx,
        principal,
        AUDIT_ACTION.EVENT_VISIT_CHANGED,
        before.id,
        Object.fromEntries(
          changed.flatMap(([field, value]) => [
            [field, value],
            [`${field}Before`, before[field]],
          ]),
        ),
      );
    });
    return setup;
  }

  async changePoster(
    principal: Principal,
    eventId: string,
    pictureId: string | null,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup } = await this.setups.each(principal, eventId, which, async (tx, { id }) => {
      const pictureBefore = await this.posters.replace(tx, principal.orgId, id, pictureId);
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_POSTER_CHANGED, id, {
        pictureId,
        pictureBefore,
      });
    });
    return setup;
  }

  /** Nobody bought a ticket because of the list it stood in. */
  async changeExplore(
    principal: Principal,
    eventId: string,
    onExplore: boolean,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup } = await this.setups.each(principal, eventId, which, async (tx, event) => {
      if (event.onExplore === onExplore) {
        return;
      }
      await tx.update(events).set({ onExplore }).where(eq(events.id, event.id));
      if (onExplore && event.status !== EVENT_STATUS.DRAFT) {
        await this.checks.ask(tx, principal.orgId, event.id);
      }
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_EXPLORE_CHANGED, event.id, {
        onExplore,
      });
    });
    return setup;
  }

  /** Once. Dates that begin at the same time of day last as long, unless theirs was said before. */
  async changeEnd(
    principal: Principal,
    eventId: string,
    input: ChangeEndDto,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const now = this.clock.now();
    let lasts: number | undefined;
    const { setup } = await this.setups.each(
      principal,
      eventId,
      which,
      async (tx, event) => {
        lasts ??= Date.parse(input.endsAt) - event.startsAt.getTime();
        const endsAt = new Date(event.startsAt.getTime() + lasts);
        const isSame = event.endsAt?.getTime() === endsAt.getTime();
        if (isSame && !event.endIsGuess) {
          return;
        }
        if (!isSame) {
          assertEndIsOpen(event, now);
        }
        // Sales that were to go on until the end still do
        const salesEndAt =
          event.salesEndAt && event.salesEndAt.getTime() === event.endsAt?.getTime()
            ? endsAt
            : event.salesEndAt;
        const times = { ...event, endsAt, salesEndAt };
        assertTimesFit(times);
        await this.setups.checkBatches(tx, event, times);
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
      },
      (other, event) => isSameTime(other, event) && isEndOpen(other, now),
    );
    return setup;
  }
}
