import { and, eq, inArray, ne, not } from 'drizzle-orm';
import { WISH_ERROR } from '@kataar/shared';
import { lockUntilCommit } from '@/common/db/lock-until-commit.js';
import { ticketWaits } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import type { List, Room } from '@/modules/wishes/types/helpers.js';

/** Refuses one more than somebody can keep. Before the insert, and in the same transaction. */
export const roomForOne = async (
  tx: Tx,
  list: List,
  { userId, eventId, most, over, full }: Room,
): Promise<void> => {
  await lockUntilCommit(tx, userId);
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
