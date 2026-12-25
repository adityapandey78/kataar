import { and, eq, inArray, ne, not } from 'drizzle-orm';
import { WISH_ERROR } from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { oneAtATime } from '@/common/db/one-at-a-time.js';
import { type savedEvents, ticketWaits } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';

type List = typeof savedEvents | typeof ticketWaits;

interface Room {
  userId: string;
  /** The one that is to be added. When it is there already it takes no more room. */
  eventId: string;
  most: number;
  /** Events of theirs that are over, which go now. */
  over: string[];
  /** What to say when there is none. */
  full: string;
}

/** Refuses one more than somebody can keep. Before the insert, and in the same transaction. */
export const roomForOne = async (
  tx: Tx,
  list: List,
  { userId, eventId, most, over, full }: Room,
): Promise<void> => {
  await oneAtATime(tx, userId);
  if (over.length > 0) {
    await tx.delete(list).where(and(eq(list.userId, userId), inArray(list.eventId, over)));
  }
  const others = await tx.$count(
    list,
    and(
      eq(list.userId, userId),
      ne(list.eventId, eventId),
      list === ticketWaits ? not(ticketWaits.stopped) : undefined,
    ),
  );
  if (others >= most) {
    throw new ConflictError(WISH_ERROR.TOO_MANY, full);
  }
};
