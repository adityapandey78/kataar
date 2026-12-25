import { Inject, Injectable } from '@nestjs/common';
import { differenceInMilliseconds } from 'date-fns';
import { and, eq, gte, isNotNull, isNull, lt, not, or, type SQL, sql } from 'drizzle-orm';
import { returnBy } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { isCheckoutOfBooking } from '@/common/db/booking-payment.js';
import { isCancelled } from '@/common/db/event-times.js';
import { vacanciesOf } from '@/common/db/free-places.js';
import { greetingsOf, isGreetingOfPerson } from '@/common/db/greeting-of-person.js';
import { isActiveHold, ticketsInHold } from '@/common/db/hold-size.js';
import {
  bookings,
  checkouts,
  eventGreetings,
  eventMoves,
  eventPeople,
  eventReports,
  events,
  holds,
  organization,
  organizerChecks,
  organizerProfiles,
  ticketWaits,
  venues,
} from '@/common/db/schema/index.js';
import { onOneLine } from '@/common/mail/on-one-line.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx, Vacancy } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import type { MailContext } from '@/worker/types/domain.js';
import type { About, MailSenderQueued } from '@/worker/types/services.js';

/** The mails about one event come one after another, and each asks whether there still are places. */
const COUNT_GOOD_FOR_MS = 5_000;
const NO_VIDEOS: MailContext['videos'] = { ofEvent: false, greetings: [] };

/** Reads what a queued mail is written from, as it is at this moment. */
@Injectable()
export class MailContextLoader {
  private lastCount: { eventId: string; at: Date; vacancy: Vacancy | undefined } | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Null once the store is gone. */
  async load(tx: Tx, queued: MailSenderQueued): Promise<MailContext | null> {
    const { orgId, eventId, userId, reportId } = queued;
    const store = await findStore(tx, orgId);
    if (!store) {
      return null;
    }
    const event = eventId === null ? null : await findEvent(tx, eventId);
    const seller = await findSeller(tx);
    const report = reportId === null ? null : await findReport(tx, reportId);
    const videos =
      reportId === null || eventId === null ? NO_VIDEOS : await findVideos(tx, eventId);
    // Strangers and organizers chose these words, and beside them stand links and commands of ours
    return {
      web: this.env.WEB_URL,
      store: onOneLine(store),
      seller: seller && onOneLine(seller),
      check: await findCheck(tx),
      event: event && onOneLine(event),
      videos: { ...videos, greetings: videos.greetings.map(onOneLine) },
      hasAccount: userId !== null,
      ...(await this.loadTickets(tx, queued, event)),
      waiter: await this.loadWaiter(tx, queued),
      report: report && onOneLine(report),
    };
  }

  /** What this buyer has for the event, and for the pass that includes it. */
  private async loadTickets(
    tx: Tx,
    queued: MailSenderQueued,
    event: { id: string; startsAt: Date } | null,
  ): Promise<Pick<MailContext, 'holder' | 'hasPass' | 'move'>> {
    const buyerOrders = ordersOfBuyer(queued);
    if (!event || !buyerOrders) {
      return { holder: null, hasPass: false, move: null };
    }
    const { moveId } = queued;
    return {
      holder: await countTickets(tx, buyerOrders, eq(holds.eventId, event.id)),
      hasPass: (await countTickets(tx, buyerOrders, isPassForDate(event.id))) !== null,
      move: moveId === null ? null : await this.findMove(tx, moveId, event, buyerOrders),
    };
  }

  private async loadWaiter(
    tx: Tx,
    { kind, eventId, userId, tries }: MailSenderQueued,
  ): Promise<MailContext['waiter']> {
    if (kind !== MAIL_KIND.WAITER_PLACES_BACK || eventId === null || userId === null) {
      return null;
    }
    return this.findPlacesForWaiter(tx, { eventId, userId }, tries === 1);
  }

  private async findMove(
    tx: Tx,
    moveId: string,
    event: { id: string; startsAt: Date },
    buyerOrders: SQL,
  ): Promise<MailContext['move']> {
    const [move] = await tx
      .select({ startsAtBefore: eventMoves.startsAtBefore, movedAt: eventMoves.movedAt })
      .from(eventMoves)
      .where(eq(eventMoves.id, moveId));
    if (!move) {
      return null;
    }
    const { startsAtBefore, movedAt } = move;
    const returnUntil = returnBy(movedAt, event.startsAt);
    const boughtBefore = and(eq(holds.eventId, event.id), lt(holds.id, moveId));
    // As `assertMayReturn` has it, and it takes an account
    const canGoBack = and(
      boughtBefore,
      isNotNull(holds.buyerId),
      or(isNotNull(checkouts.id), eq(bookings.totalMinor, 0)),
    );
    return {
      startsAtBefore,
      returnBy: returnUntil,
      holder: await countTickets(tx, buyerOrders, boughtBefore),
      returnable:
        this.clock.now() < returnUntil ? await countTickets(tx, buyerOrders, canGoBack) : null,
    };
  }

  /**
   * Null when the places are gone before the mail is, or when they hold some themselves. Then they have heard nothing and keep their turn,
   * unless an earlier try may have reached them: once a day is a promise, so they wait for the next day.
   */
  private async findPlacesForWaiter(
    tx: Tx,
    { eventId, userId }: About,
    isFirstTry: boolean,
  ): Promise<MailContext['waiter']> {
    const isTheirWait = and(
      eq(ticketWaits.eventId, eventId),
      eq(ticketWaits.userId, userId),
      eq(ticketWaits.waits, false),
      not(ticketWaits.stopped),
    );
    const [wait] = await tx
      .select({ stopCode: ticketWaits.stopCode })
      .from(ticketWaits)
      .where(isTheirWait);
    if (!wait) {
      return null;
    }
    const now = this.clock.now();
    const vacancy = await this.countVacancy(tx, eventId, now);
    const openHolds = await tx.$count(
      holds,
      and(eq(holds.eventId, eventId), eq(holds.buyerId, userId), isActiveHold(now)),
    );
    if (vacancy?.isSelling && vacancy.free > 0 && openHolds === 0) {
      return { places: vacancy.free, stopCode: wait.stopCode };
    }
    if (isFirstTry) {
      await tx.update(ticketWaits).set({ waits: true, toldAt: null }).where(isTheirWait);
    }
    return null;
  }

  private async countVacancy(tx: Tx, eventId: string, now: Date): Promise<Vacancy | undefined> {
    const { lastCount } = this;
    if (
      lastCount?.eventId === eventId &&
      differenceInMilliseconds(now, lastCount.at) < COUNT_GOOD_FOR_MS
    ) {
      return lastCount.vacancy;
    }
    const vacancy = (await vacanciesOf(tx, [eventId], now)).get(eventId);
    this.lastCount = { eventId, at: now, vacancy };
    return vacancy;
  }
}

const findStore = async (tx: Tx, orgId: string) => {
  const [store] = await tx
    .select({ name: organization.name, slug: organization.slug })
    .from(organization)
    .where(eq(organization.id, orgId));
  return store ?? null;
};

const findSeller = async (tx: Tx) => {
  const [seller] = await tx
    .select({
      legalName: organizerProfiles.legalName,
      phone: organizerProfiles.phone,
      email: organizerProfiles.email,
    })
    .from(organizerProfiles);
  return seller ?? null;
};

const findCheck = async (tx: Tx) => {
  const [check] = await tx
    .select({ state: organizerChecks.state, reason: organizerChecks.reason })
    .from(organizerChecks);
  return check ?? null;
};

const findEvent = async (tx: Tx, eventId: string) => {
  const [event] = await tx
    .select({
      id: events.id,
      name: events.name,
      type: events.type,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      doorsAt: events.doorsAt,
      timezone: venues.timezone,
      venue: venues.name,
      onSale: sql<boolean>`${events.status} = 'on_sale'`,
      takenOffBecause: events.takenOffBecause,
      stoppedBecause: events.stoppedBecause,
      cancelled: isCancelled,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(eq(events.id, eventId));
  return event ?? null;
};

const findReport = async (tx: Tx, reportId: string) => {
  const [report] = await tx.select().from(eventReports).where(eq(eventReports.id, reportId));
  return report ?? null;
};

const findVideos = async (tx: Tx, eventId: string): Promise<MailContext['videos']> => {
  const [event] = await tx
    .select({ id: events.id, seriesId: events.seriesId, videoId: events.videoId })
    .from(events)
    .where(eq(events.id, eventId));
  if (!event) {
    return { ofEvent: false, greetings: [] };
  }
  const greetings = await tx
    .select({ id: eventGreetings.id, performer: eventPeople.name })
    .from(eventGreetings)
    .innerJoin(eventPeople, isGreetingOfPerson)
    .where(and(greetingsOf(tx, event), isNotNull(eventGreetings.shownAt)));
  return { ofEvent: event.videoId !== null, greetings };
};

/** Of an account, or of everybody at the box office who left the address of this booking. */
const ordersOfBuyer = ({ userId, bookingId }: MailSenderQueued): SQL | null => {
  if (userId !== null) {
    return eq(holds.buyerId, userId);
  }
  if (bookingId === null) {
    return null;
  }
  return sql`${holds.buyerId} is null and lower(${bookings.buyerEmail}) = (select lower(told.buyer_email) from ${bookings} told where told.id = ${bookingId})`;
};

/** Of the orders for a pass that lets people in on this date too. */
const isPassForDate = (eventId: string): SQL =>
  sql`${holds.eventId} in (select pass.id from ${events} pass join ${events} date on date.series_id = pass.series_id where date.id = ${eventId} and pass.is_pass and pass.cancelled_at is null)`;

/**
 * Null for somebody who has none left. What went back because the event is cancelled counts as theirs. The money is all that they paid,
 * booking fee included.
 */
const countTickets = async (
  tx: Tx,
  buyerOrders: SQL,
  condition: SQL | undefined,
): Promise<MailContext['holder']> => {
  const [counted] = await tx
    .select({
      tickets: sql<number>`sum(${ticketsInHold})`.mapWith(Number),
      totalMinor:
        sql<number>`sum(coalesce(${checkouts.amountMinor}, ${bookings.totalMinor}))`.mapWith(
          Number,
        ),
      currency: sql<string>`min(${bookings.currency})`,
    })
    .from(holds)
    .innerJoin(bookings, eq(bookings.holdId, holds.id))
    .innerJoin(events, eq(events.id, holds.eventId))
    .leftJoin(checkouts, isCheckoutOfBooking)
    .where(
      and(
        condition,
        buyerOrders,
        or(isNull(bookings.cancelledAt), gte(bookings.cancelledAt, events.cancelledAt)),
      ),
    );
  return counted && counted.tickets > 0 ? counted : null;
};
