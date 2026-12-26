import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import {
  type AddedDates,
  AUDIT_ACTION,
  EVENT_STATUS,
  type EventSetup,
  PERMISSION,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { oneRow } from '@/common/db/db.js';
import { events, ticketTypes } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  assertBatchesFit,
  assertPlacesLeftForLastBatch,
} from '@/modules/catalog/domain/batches.js';
import {
  resolveSectionLimits,
  validateTicketTypes,
} from '@/modules/catalog/domain/event-sections.js';
import {
  assertIsDraft,
  assertIsLatestVersion,
  assertNeverOnSale,
} from '@/modules/catalog/domain/event-state.js';
import { assertDraftTimesFit } from '@/modules/catalog/domain/event-times.js';
import {
  assertIsDate,
  assertIsInSeries,
  assertPassKeepsADate,
  isSameTimeOfDay,
  shiftWithSeries,
} from '@/modules/catalog/domain/series.js';
import type { ChangeEventDto } from '@/modules/catalog/dto/change-event.dto.js';
import type {
  CreateEventDto,
  EventDateDto,
  EventDto,
} from '@/modules/catalog/dto/create-event.dto.js';
import {
  toBatches,
  toEventColumns,
  toTimesOfNewDate,
} from '@/modules/catalog/helpers/event-columns.js';
import { isMediaChoice } from '@/modules/catalog/helpers/media-choice.js';
import { copyPrices, insertPrices } from '@/modules/catalog/repositories/event-prices.js';
import {
  findOthersNotCancelled,
  insertDrafts,
  newIdInSeries,
} from '@/modules/catalog/repositories/series.js';
import { findVenue } from '@/modules/catalog/repositories/venues.js';
import { EventVideosService } from '@/modules/catalog/services/event-videos.service.js';
import { PeopleService } from '@/modules/catalog/services/people.service.js';
import { PostersService } from '@/modules/catalog/services/posters.service.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import type { EventTimes } from '@/modules/catalog/types/domain.js';
import type { EventColumns, WhichDates } from '@/modules/catalog/types/services.js';

/** Drafts: made, changed, copied to more dates and deleted. `EventSalesService` puts them on sale, and `DetailsService` changes what is only said about an event. */
@Injectable()
export class EventsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly posters: PostersService,
    private readonly videos: EventVideosService,
    private readonly people: PeopleService,
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  get(orgId: string, eventId: string): Promise<EventSetup> {
    return this.tenantDb.withTenant(orgId, (tx) => this.setups.find(tx, eventId));
  }

  create(principal: Principal, input: CreateEventDto): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const columns = toEventColumns(input, this.clock.now());
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const passColumns = await this.findPassColumns(tx, input.passFor);
      const { limits, capacity } = await checkPrices(tx, input, columns, this.clock.now());
      const poster = await this.posters.takeColumns(tx, input.posterId ?? null);
      const video = await this.videos.takeColumns(
        tx,
        input.videoId ?? null,
        input.videoWords ?? null,
      );
      const { id: eventId } = oneRow(
        await tx
          .insert(events)
          .values({ orgId, ...columns, ...poster, ...video, capacity, ...passColumns })
          .returning({ id: events.id }),
      );
      await insertPrices(tx, { orgId, eventId }, input.ticketTypes, limits);
      await this.people.replace(tx, principal, [eventId], input);
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_CREATED, eventId);
      if (input.moreDates?.length) {
        await this.insertDates(tx, principal, eventId, input.moreDates);
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** Replaces a draft with what is sent, prices included. `scope` can also change the other drafts of its series: each keeps its day. */
  change(
    principal: Principal,
    eventId: string,
    input: ChangeEventDto,
    scope: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const columns = toEventColumns(input, this.clock.now());
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, scope);
      assertIsDraft(event.status);
      assertIsLatestVersion(event.version, input.version);
      const prices = await checkPrices(tx, input, columns, this.clock.now());
      const { limits, capacity, timezone } = prices;

      await this.updateDraft(tx, principal, event, input, { ...columns, capacity });
      const otherDrafts = others.filter(({ status }) => status === EVENT_STATUS.DRAFT);
      for (const draft of otherDrafts) {
        const times = this.timesOfOtherDraft(draft, event, columns, timezone);
        await this.updateDraft(tx, principal, draft, input, { ...columns, ...times, capacity });
      }

      const otherIds = otherDrafts.map(({ id }) => id);
      const changedIds = [eventId, ...otherIds];
      // Takes the sections' prices with them
      await tx.delete(ticketTypes).where(inArray(ticketTypes.eventId, changedIds));
      await insertPrices(tx, { orgId, eventId }, input.ticketTypes, limits);
      await copyPrices(tx, eventId, otherIds);
      await this.people.replace(tx, principal, changedIds, input);
      await this.setups.assertSeriesDatesFit(tx, event.seriesId);
      if (input.moreDates?.length) {
        await this.insertDates(tx, principal, eventId, input.moreDates);
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** A draft that nobody could buy, for good. Of a series, this date alone: the others go on, and so does the address of the series. */
  remove(principal: Principal, eventId: string): Promise<void> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { orgId } = principal;
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event } = await this.setups.lock(tx, eventId);
      assertNeverOnSale(event);
      if (event.seriesId !== null) {
        assertPassKeepsADate(event, await findOthersNotCancelled(tx, eventId, event.seriesId));
      }
      // Pictures and a video that nothing else shows are let go, and performers take their greetings along
      await this.posters.replace(tx, orgId, eventId, null);
      await this.videos.replace(tx, orgId, eventId, null, null);
      await this.people.replace(tx, principal, [eventId], { performers: [], sponsors: [] });
      // Its prices go with it
      await tx.delete(events).where(eq(events.id, eventId));
      // The name, because from now on there is nothing left to look it up in
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_DELETED, eventId, {
        name: event.name,
        startsAt: event.startsAt,
      });
    });
  }

  /** Drafts like the event, with its prices and words. They make it a series, if it is none yet. */
  addDates(principal: Principal, eventId: string, dates: EventDateDto[]): Promise<AddedDates> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    return this.tenantDb.withTenant(principal.orgId, (tx) =>
      this.insertDates(tx, principal, eventId, dates),
    );
  }

  /** What makes a new event a pass for all dates of the series that `dateId` belongs to. */
  private async findPassColumns(tx: Tx, dateId: string | undefined) {
    if (dateId === undefined) {
      return {};
    }
    const { event } = await this.setups.lock(tx, dateId);
    assertIsInSeries(event);
    const { seriesId } = event;
    return { id: newIdInSeries(seriesId), seriesId, isPass: true };
  }

  private async updateDraft(
    tx: Tx,
    principal: Principal,
    draft: EventSetup,
    input: ChangeEventDto,
    columns: EventColumns & { capacity: number | null },
  ): Promise<void> {
    const { orgId } = principal;
    const { onExplore, posterId, videoId, videoWords } = input;
    // Left out by whoever does not know of it, it stays as it is: a private event does not get on Explore by that
    await tx
      .update(events)
      .set({ ...columns, onExplore: onExplore ?? draft.onExplore })
      .where(eq(events.id, draft.id));
    if (isMediaChoice(posterId, this.storage.isOn)) {
      await this.posters.replace(tx, orgId, draft.id, posterId);
    }
    if (isMediaChoice(videoId, this.storage.isOn)) {
      await this.videos.replace(tx, orgId, draft.id, videoId, videoWords ?? null);
    }
    await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_UPDATED, draft.id);
  }

  /** When another draft of the series takes place, once `event` has got the times in `columns`. */
  private timesOfOtherDraft(
    draft: EventSetup,
    event: EventSetup,
    columns: EventColumns,
    timezone: string,
  ): EventTimes & { endIsGuess: boolean } {
    const times = shiftWithSeries(draft, event, columns, timezone);
    const takesOverEnd = isSameTimeOfDay(draft, event);
    const endIsGuess = takesOverEnd
      ? columns.endIsGuess && times.endsAt !== null
      : draft.endIsGuess;
    assertDraftTimesFit(times, endIsGuess, this.clock.now());
    return { ...times, endIsGuess };
  }

  private async insertDates(
    tx: Tx,
    principal: Principal,
    eventId: string,
    dates: EventDateDto[],
  ): Promise<AddedDates> {
    const { event } = await this.setups.lock(tx, eventId);
    assertIsDate(event);
    const seriesId = event.seriesId ?? event.id;
    if (event.seriesId === null) {
      await tx.update(events).set({ seriesId }).where(eq(events.id, eventId));
    }

    const added = await insertDrafts(tx, eventId, seriesId, this.timesOfNewDates(event, dates));
    await this.setups.assertSeriesDatesFit(tx, seriesId);
    const addedIds = added.map(({ id }) => id);
    await copyPrices(tx, eventId, addedIds);
    await this.people.copyToDates(tx, eventId, addedIds);
    for (const id of addedIds) {
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_CREATED, id);
    }
    return { seriesId, added };
  }

  /** The soonest first. */
  private timesOfNewDates(event: EventSetup, dates: EventDateDto[]): EventTimes[] {
    const now = this.clock.now();
    const salesOpenAt = event.salesOpenAt && event.salesOpenAt > now ? event.salesOpenAt : null;
    const allTimes = dates
      .map((date) => ({ ...toTimesOfNewDate(date, event), salesOpenAt }))
      .toSorted((a, b) => Number(a.startsAt) - Number(b.startsAt));
    for (const times of allTimes) {
      assertDraftTimesFit(times, event.endIsGuess, now);
    }
    return allTimes;
  }
}

/** Checks the ticket types, limits and batches that were sent against the venue. */
const checkPrices = async (
  tx: Tx,
  { venueId, ticketTypes: types, sectionLimits }: EventDto,
  times: EventTimes,
  now: Date,
) => {
  const { sections, timezone } = await findVenue(tx, venueId);
  validateTicketTypes(
    sections.map(({ id }) => id),
    types,
  );
  const { limits, capacity } = resolveSectionLimits(sections, sectionLimits ?? []);
  const typesWithBatches = types.map((type) => ({ ...type, batches: toBatches(type.batches) }));
  assertBatchesFit(typesWithBatches, times, now);
  for (const type of typesWithBatches) {
    assertPlacesLeftForLastBatch(type, type.batches, sections, limits);
  }
  return { limits, capacity, timezone };
};
