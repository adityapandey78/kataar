import { inArray, sql } from 'drizzle-orm';
import { buyerIdentity } from '@/common/db/buyer-identity.js';
import { toTimestamptz } from '@/common/db/event-times.js';
import { bookings, holds, mailQueue } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import type { NewMail, ToHolders } from '@/common/types/mail.js';

/** Has the worker send mails about a change, in the transaction of the change: either both happen or neither. */
export const queueMail = async (tx: Tx, now: Date, ...mails: NewMail[]): Promise<void> => {
  await tx.insert(mailQueue).values(mails.map((mail) => ({ ...mail, dueAt: now })));
};

/** One mail for everybody who has such tickets, and whom we can write to. */
export const queueMailToHolders = async (
  tx: Tx,
  now: Date,
  { kind, orgId, eventId, moveId, buyersOf = [eventId] }: ToHolders,
): Promise<void> => {
  if (buyersOf.length === 0) {
    return;
  }
  await tx.execute(sql`
    insert into ${mailQueue} (kind, org_id, event_id, move_id, user_id, booking_id, due_at)
    select ${kind}, ${orgId}::uuid, ${eventId}::uuid, ${moveId ?? null}::uuid, ${holds.buyerId}, case when ${holds.buyerId} is null then min(${bookings.id}::text)::uuid end, ${toTimestamptz(now)}
    from ${holds} join ${bookings} on ${bookings.holdId} = ${holds.id}
    where ${inArray(holds.eventId, buyersOf)} and ${bookings.cancelledAt} is null and ${buyerIdentity} is not null
    group by ${holds.buyerId}, ${buyerIdentity}`);
};
