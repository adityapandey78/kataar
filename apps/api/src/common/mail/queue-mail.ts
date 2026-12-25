import { sql } from 'drizzle-orm';
import type { HolderMailKind, MailKind, PersonMailKind } from '@/common/constants/mails.js';
import type { Tx } from '@/common/db/db.js';
import { moment } from '@/common/db/event-times.js';
import { bookings, holds, mailQueue } from '@/common/db/schema/index.js';

type NewMail = { orgId: string; eventId?: string; reportId?: string } & ({ kind: Exclude<MailKind, PersonMailKind> } | { kind: PersonMailKind; eventId: string; userId: string });

/** Has the worker send mails about a change, in the transaction of the change: either both happen or neither. */
export async function queueMail(tx: Tx, now: Date, ...mails: NewMail[]): Promise<void> {
  await tx.insert(mailQueue).values(mails.map((mail) => ({ ...mail, dueAt: now })));
}

/** One mail for everybody who has tickets for the event. */
export async function queueMailToHolders(tx: Tx, now: Date, { kind, orgId, eventId }: { kind: HolderMailKind; orgId: string; eventId: string }): Promise<void> {
  await tx.execute(sql`
    insert into ${mailQueue} (kind, org_id, event_id, user_id, due_at)
    select distinct ${kind}, ${orgId}::uuid, ${eventId}::uuid, ${holds.buyerId}, ${moment(now)}
    from ${holds} join ${bookings} on ${bookings.holdId} = ${holds.id}
    where ${holds.eventId} = ${eventId} and ${bookings.cancelledAt} is null and ${holds.buyerId} is not null`);
}
