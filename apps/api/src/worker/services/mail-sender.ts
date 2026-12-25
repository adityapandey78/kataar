import { Inject, Injectable, Logger } from '@nestjs/common';
import { addMilliseconds } from 'date-fns';
import { and, asc, eq, gte, isNotNull, isNull, lt, lte, not, or, type SQL, sql } from 'drizzle-orm';
import { MINUTE_MS, returnBy } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { isCheckoutOfBooking } from '@/common/db/booking-payment.js';
import { DB } from '@/common/db/db.js';
import { isCancelled } from '@/common/db/event-times.js';
import { vacanciesOf } from '@/common/db/free-places.js';
import { greetingsOf, isGreetingOfPerson } from '@/common/db/greeting-of-person.js';
import { ticketsInHold, isActiveHold } from '@/common/db/hold-size.js';
import {
  bookings,
  checkouts,
  eventGreetings,
  eventMoves,
  eventPeople,
  eventReports,
  events,
  holds,
  mailQueue,
  member,
  organization,
  organizerChecks,
  organizerProfiles,
  ticketWaits,
  user,
  venues,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { MailService } from '@/common/mail/mail.service.js';
import { plain } from '@/common/mail/plain.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx, Vacancy } from '@/common/types/db.js';
import type { MailMessage } from '@/common/types/mail.js';
import { ENV, type Env } from '@/config/env.js';
import { MAIL_RECIPIENT, MAIL_REFUSAL } from '@/worker/constants/worker.js';
import { retryDelayMs } from '@/worker/domain/retry.js';
import { trustMail } from '@/worker/domain/trust-mail.js';
import { refusalOf } from '@/worker/helpers/mail-refusal.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';
import type { MailContext } from '@/worker/types/domain.js';
import type { About, MailSenderQueued } from '@/worker/types/services.js';

const IDLE_MS = 1_000;
/** Longer than a mail server may take. A worker that dies with one in hand leaves it to the next one after this. */
const LEASE_MS = 15 * MINUTE_MS;
/** The mails about one event come one after another, and each asks whether there still are places. */
const COUNT_GOOD_FOR_MS = 5_000;
/** About a day and a half. */
const MAX_TRIES = 45;

/**
 * Sends the mails that wait in the queue. Each is written from what is true now, so a decision that was taken back meanwhile tells nobody anything.
 * ponytail: one after another, about 20 in a second. An event with 5,000 buyers takes some minutes; send several at once when that is too slow.
 */
@Injectable()
export class MailSender {
  private readonly logger = new Logger('MailSender');
  private counted: { eventId: string; at: Date; vacancy: Vacancy | undefined } | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DB) private readonly db: Db,
    private readonly tenantDb: TenantDb,
    private readonly mail: MailService,
  ) {}

  run(signal: AbortSignal): Promise<void> {
    return untilStopped(signal, this.logger, async () => {
      const queued = await this.claim();
      if (queued) {
        await this.handle(queued);
      } else {
        await pause(IDLE_MS, signal);
      }
    });
  }

  /** Takes what is due by making it due later, so that no other worker gets it. */
  private async claim(): Promise<MailSenderQueued | undefined> {
    const due = this.db
      .select({ id: mailQueue.id })
      .from(mailQueue)
      .where(lte(mailQueue.dueAt, this.clock.now()))
      .orderBy(asc(mailQueue.dueAt), asc(mailQueue.id))
      .limit(1)
      .for('update', { skipLocked: true });
    const [queued] = await this.db
      .update(mailQueue)
      .set({ dueAt: this.inFuture(LEASE_MS), tries: sql`${mailQueue.tries} + 1` })
      // Not `in`: with that, Postgres may look for the one that is due again and again, and take them all
      .where(eq(mailQueue.id, due))
      .returning();
    return queued;
  }

  private async handle(queued: MailSenderQueued): Promise<void> {
    const { tries } = queued;
    try {
      const message = await this.write(queued);
      if (message) {
        await this.mail.send(message);
      }
    } catch (error) {
      if (refusalOf(error) !== MAIL_REFUSAL.FOR_GOOD && tries < MAX_TRIES) {
        this.logger.warn(`Mail ${queued.id} is sent again later: ${describeError(error)}`);
        await this.db
          .update(mailQueue)
          .set({ dueAt: this.inFuture(retryDelayMs(tries)) })
          .where(eq(mailQueue.id, queued.id));
        return;
      }
      this.logger.error(`Mail ${queued.id} (${queued.kind}) is given up: ${describeError(error)}`);
    }
    await this.db.delete(mailQueue).where(eq(mailQueue.id, queued.id));
  }

  /** Null when there is nothing to tell any more, or nobody to tell it to. */
  private write(queued: MailSenderQueued): Promise<MailMessage | null> {
    const write = async (tx: Tx) => {
      const told = await this.loadMailContext(tx, queued);
      const letter = told && trustMail(queued.kind, told);
      if (!letter) {
        return null;
      }
      const { SUPPORT_EMAIL: us } = this.env;
      const [to, replyTo] = await addresses(tx, queued, told, us);
      return to ? { to, ...(replyTo && { replyTo }), ...letter } : null;
    };
    // Who waits for places is not for the organization to see, whose transaction the others are
    return queued.kind === MAIL_KIND.WAITER_PLACES_BACK
      ? this.tenantDb.asKataar(queued.orgId, write)
      : this.tenantDb.withTenant(queued.orgId, write);
  }

  private async loadMailContext(tx: Tx, queued: MailSenderQueued): Promise<MailContext | null> {
    const { kind, orgId, eventId, userId, reportId, moveId } = queued;
    const [store] = await tx
      .select({ name: organization.name, slug: organization.slug })
      .from(organization)
      .where(eq(organization.id, orgId));
    if (!store) {
      return null;
    }
    const [seller] = await tx
      .select({
        legalName: organizerProfiles.legalName,
        phone: organizerProfiles.phone,
        email: organizerProfiles.email,
      })
      .from(organizerProfiles);
    const [check] = await tx
      .select({ state: organizerChecks.state, reason: organizerChecks.reason })
      .from(organizerChecks);
    const [event] =
      eventId === null
        ? []
        : await tx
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
    const videos =
      reportId === null || eventId === null
        ? { ofEvent: false, greetings: [] }
        : await videosOf(tx, eventId);
    const [report] =
      reportId === null
        ? []
        : await tx.select().from(eventReports).where(eq(eventReports.id, reportId));
    const about = userId === null || eventId === null ? null : { eventId, userId };
    const theirs = ordersOf(queued);
    const holder =
      event && theirs ? await ticketsFor(tx, theirs, eq(holds.eventId, event.id)) : null;
    const hasPass =
      event !== undefined &&
      theirs !== null &&
      (await ticketsFor(tx, theirs, isPassFor(event.id))) !== null;
    const move =
      event && theirs && moveId !== null ? await this.moveFor(tx, moveId, event, theirs) : null;
    const waiter =
      about && kind === MAIL_KIND.WAITER_PLACES_BACK
        ? await this.placesFor(tx, about, queued.tries === 1)
        : null;
    // Strangers and organizers chose these words, and beside them stand links and commands of ours
    return {
      web: this.env.WEB_URL,
      store: plain(store),
      seller: seller ? plain(seller) : null,
      check: check ?? null,
      event: event ? plain(event) : null,
      videos: { ...videos, greetings: videos.greetings.map(plain) },
      holder,
      hasAccount: userId !== null,
      hasPass,
      move,
      waiter,
      report: report ? plain(report) : null,
    };
  }

  private async moveFor(
    tx: Tx,
    moveId: string,
    event: { id: string; startsAt: Date },
    theirs: SQL,
  ): Promise<MailContext['move']> {
    const [move] = await tx
      .select({ startsAtBefore: eventMoves.startsAtBefore, movedAt: eventMoves.movedAt })
      .from(eventMoves)
      .where(eq(eventMoves.id, moveId));
    if (!move) {
      return null;
    }
    const { startsAtBefore, movedAt } = move;
    const until = returnBy(movedAt, event.startsAt);
    const before = and(eq(holds.eventId, event.id), lt(holds.id, moveId));
    // As `assertMayReturn` has it, and it takes an account
    const canGoBack = and(
      before,
      isNotNull(holds.buyerId),
      or(isNotNull(checkouts.id), eq(bookings.totalMinor, 0)),
    );
    return {
      startsAtBefore,
      returnBy: until,
      holder: await ticketsFor(tx, theirs, before),
      returnable: this.clock.now() < until ? await ticketsFor(tx, theirs, canGoBack) : null,
    };
  }

  /**
   * Null when the places are gone before the mail is, or when they hold some themselves. Then they have heard nothing and keep their turn,
   * unless an earlier try may have reached them: once a day is a promise, so they wait for the next day.
   */
  private async placesFor(
    tx: Tx,
    { eventId, userId }: About,
    isFirstTry: boolean,
  ): Promise<MailContext['waiter']> {
    const theirs = and(
      eq(ticketWaits.eventId, eventId),
      eq(ticketWaits.userId, userId),
      eq(ticketWaits.waits, false),
      not(ticketWaits.stopped),
    );
    const [wait] = await tx
      .select({ stopCode: ticketWaits.stopCode })
      .from(ticketWaits)
      .where(theirs);
    if (!wait) {
      return null;
    }
    const now = this.clock.now();
    const vacancy = await this.vacancy(tx, eventId, now);
    const holding = await tx.$count(
      holds,
      and(eq(holds.eventId, eventId), eq(holds.buyerId, userId), isActiveHold(now)),
    );
    if (vacancy?.isSelling && vacancy.free > 0 && holding === 0) {
      return { places: vacancy.free, stopCode: wait.stopCode };
    }
    if (isFirstTry) {
      await tx.update(ticketWaits).set({ waits: true, toldAt: null }).where(theirs);
    }
    return null;
  }

  private async vacancy(tx: Tx, eventId: string, now: Date): Promise<Vacancy | undefined> {
    const { counted } = this;
    if (counted?.eventId === eventId && now.getTime() - counted.at.getTime() < COUNT_GOOD_FOR_MS) {
      return counted.vacancy;
    }
    const vacancy = (await vacanciesOf(tx, [eventId], now)).get(eventId);
    this.counted = { eventId, at: now, vacancy };
    return vacancy;
  }

  private inFuture(ms: number): Date {
    return addMilliseconds(this.clock.now(), ms);
  }
}

/** Who it goes to, and who hears an answer to it. */
const addresses = async (
  tx: Tx,
  { kind, orgId, userId, bookingId }: MailSenderQueued,
  { report }: MailContext,
  us: string,
): Promise<[to: string | null, replyTo: string | null]> => {
  const [whom] = kind.split('.');
  switch (whom) {
    case MAIL_RECIPIENT.KATAAR:
      return [us, report?.email ?? null];
    case MAIL_RECIPIENT.REPORTER:
      return [report?.email ?? null, us];
    case MAIL_RECIPIENT.TICKET_HOLDER:
    case MAIL_RECIPIENT.WAITING_BUYER: {
      const [person] =
        userId === null
          ? []
          : await tx.select({ email: user.email }).from(user).where(eq(user.id, userId));
      const [typed] =
        bookingId === null
          ? []
          : await tx
              .select({ email: bookings.buyerEmail })
              .from(bookings)
              .where(eq(bookings.id, bookingId));
      return [person?.email ?? typed?.email ?? null, us];
    }
    default: {
      const owners = await tx
        .select({ email: user.email })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(and(eq(member.organizationId, orgId), eq(member.role, 'owner')));
      return [owners.map(({ email }) => email).join(', ') || null, us];
    }
  }
};

const videosOf = async (tx: Tx, eventId: string): Promise<MailContext['videos']> => {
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
const ordersOf = ({ userId, bookingId }: MailSenderQueued): SQL | null => {
  if (userId !== null) {
    return eq(holds.buyerId, userId);
  }
  if (bookingId === null) {
    return null;
  }
  return sql`${holds.buyerId} is null and lower(${bookings.buyerEmail}) = (select lower(told.buyer_email) from ${bookings} told where told.id = ${bookingId})`;
};

/** Of the orders for a pass that lets people in on this date too. */
const isPassFor = (eventId: string): SQL =>
  sql`${holds.eventId} in (select pass.id from ${events} pass join ${events} date on date.series_id = pass.series_id where date.id = ${eventId} and pass.is_pass and pass.cancelled_at is null)`;

/**
 * Null for somebody who has none left. What went back because the event is cancelled counts as theirs. The money is all that they paid,
 * booking fee included.
 */
const ticketsFor = async (
  tx: Tx,
  theirs: SQL,
  which: SQL | undefined,
): Promise<MailContext['holder']> => {
  const [has] = await tx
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
        which,
        theirs,
        or(isNull(bookings.cancelledAt), gte(bookings.cancelledAt, events.cancelledAt)),
      ),
    );
  return has && has.tickets > 0 ? has : null;
};
