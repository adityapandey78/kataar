import { Inject, Injectable, Logger } from '@nestjs/common';
import { addMilliseconds } from 'date-fns';
import { and, asc, eq, lte, sql } from 'drizzle-orm';
import { MINUTE_MS, ORG_ROLE } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { DB } from '@/common/db/db.js';
import { bookings, mailQueue, member, user } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { MailService } from '@/common/mail/mail.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx } from '@/common/types/db.js';
import type { MailMessage } from '@/common/types/mail.js';
import { ENV, type Env } from '@/config/env.js';
import { MAIL_RECIPIENT, MAIL_REFUSAL } from '@/worker/constants/worker.js';
import { retryDelayMs } from '@/worker/domain/retry.js';
import { trustMail } from '@/worker/domain/trust-mail.js';
import { refusalOf } from '@/worker/helpers/mail-refusal.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';
import { MailContextLoader } from '@/worker/services/mail-context-loader.js';
import type { MailContext } from '@/worker/types/domain.js';
import type { MailSenderQueued } from '@/worker/types/services.js';

const IDLE_MS = 1_000;
/** Longer than a mail server may take. A worker that dies with one in hand leaves it to the next one after this. */
const LEASE_MS = 15 * MINUTE_MS;
/** About a day and a half. */
const MAX_TRIES = 45;

/**
 * Sends the mails that wait in the queue. Each is written from what is true now, so a decision that was taken back meanwhile tells nobody anything.
 * ponytail: one after another, about 20 in a second. An event with 5,000 buyers takes some minutes; send several at once when that is too slow.
 */
@Injectable()
export class MailSender {
  private readonly logger = new Logger('MailSender');

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DB) private readonly db: Db,
    private readonly tenantDb: TenantDb,
    private readonly mail: MailService,
    private readonly mailContext: MailContextLoader,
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
      const context = await this.mailContext.load(tx, queued);
      const letter = context && trustMail(queued.kind, context);
      if (!letter) {
        return null;
      }
      const { to, replyTo } = await addressesOf(tx, queued, context, this.env.SUPPORT_EMAIL);
      return to ? { to, ...(replyTo && { replyTo }), ...letter } : null;
    };
    // Who waits for places is not for the organization to see, whose transaction the others are
    return queued.kind === MAIL_KIND.WAITER_PLACES_BACK
      ? this.tenantDb.asKataar(queued.orgId, write)
      : this.tenantDb.withTenant(queued.orgId, write);
  }

  private inFuture(ms: number): Date {
    return addMilliseconds(this.clock.now(), ms);
  }
}

/** Who it goes to, and who hears an answer to it. */
const addressesOf = async (
  tx: Tx,
  queued: MailSenderQueued,
  { report }: MailContext,
  supportEmail: string,
): Promise<{ to: string | null; replyTo: string | null }> => {
  const [recipient] = queued.kind.split('.');
  switch (recipient) {
    case MAIL_RECIPIENT.KATAAR:
      return { to: supportEmail, replyTo: report?.email ?? null };
    case MAIL_RECIPIENT.REPORTER:
      return { to: report?.email ?? null, replyTo: supportEmail };
    case MAIL_RECIPIENT.TICKET_HOLDER:
    case MAIL_RECIPIENT.WAITING_BUYER:
      return { to: await findBuyerEmail(tx, queued), replyTo: supportEmail };
    default:
      return { to: await findOwnerEmails(tx, queued.orgId), replyTo: supportEmail };
  }
};

/** Of the account, or the address that was typed at the box office. */
const findBuyerEmail = async (
  tx: Tx,
  { userId, bookingId }: MailSenderQueued,
): Promise<string | null> => {
  if (userId !== null) {
    const [account] = await tx.select({ email: user.email }).from(user).where(eq(user.id, userId));
    if (account) {
      return account.email;
    }
  }
  if (bookingId === null) {
    return null;
  }
  const [booking] = await tx
    .select({ email: bookings.buyerEmail })
    .from(bookings)
    .where(eq(bookings.id, bookingId));
  return booking?.email ?? null;
};

const findOwnerEmails = async (tx: Tx, orgId: string): Promise<string | null> => {
  const owners = await tx
    .select({ email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, orgId), eq(member.role, ORG_ROLE.OWNER)));
  return owners.map(({ email }) => email).join(', ') || null;
};
