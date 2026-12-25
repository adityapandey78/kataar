import { inArray, sql } from 'drizzle-orm';
import type { HolderMailKind, MailKind, PersonMailKind } from '@/common/constants/mails.js';
import type { Tx } from '@/common/db/db.js';
import { moment } from '@/common/db/event-times.js';
import { bookings, holds, mailQueue } from '@/common/db/schema/index.js';
import { someone } from '@/common/db/someone.js';

type NewMail = { orgId: string; eventId?: string; reportId?: string } & (
  | { kind: Exclude<MailKind, PersonMailKind> }
  | { kind: PersonMailKind; eventId: string; userId: string; moveId?: string }
);

/** Has the worker send mails about a change, in the transaction of the change: either both happen or neither. */
export const queueMail = async (tx: Tx, now: Date, ...mails: NewMail[]): Promise<void> => {
  await tx.insert(mailQueue).values(mails.map((mail) => ({ ...mail, dueAt: now })));
};

interface ToHolders {
  kind: HolderMailKind;
  orgId: string;
  eventId: string;
  moveId?: string;
  /** Whose buyers hear of it: also those of a pass for its whole series, or those alone. Left out: its own. */
  buyersOf?: string[];
}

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
    select ${kind}, ${orgId}::uuid, ${eventId}::uuid, ${moveId ?? null}::uuid, ${holds.buyerId}, case when ${holds.buyerId} is null then min(${bookings.id}::text)::uuid end, ${moment(now)}
    from ${holds} join ${bookings} on ${bookings.holdId} = ${holds.id}
    where ${inArray(holds.eventId, buyersOf)} and ${bookings.cancelledAt} is null and ${someone} is not null
    group by ${holds.buyerId}, ${someone}`);
};
