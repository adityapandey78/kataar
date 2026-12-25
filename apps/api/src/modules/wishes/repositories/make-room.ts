import { and, eq, inArray, ne, not } from 'drizzle-orm';
import { WISH_ERROR } from '@kataar/shared';
import { lockUntilCommit } from '@/common/db/lock-until-commit.js';
import { ticketWaits } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import type { RoomRequest, WishTable } from '@/modules/wishes/types/helpers.js';

/** Refuses one more than somebody can keep. Before the insert, and in the same transaction. */
export const makeRoom = async (
  tx: Tx,
  table: WishTable,
  { userId, eventId, maxEvents, overEventIds, fullMessage }: RoomRequest,
): Promise<void> => {
  await lockUntilCommit(tx, userId);
  if (overEventIds.length > 0) {
    await tx
      .delete(table)
      .where(and(eq(table.userId, userId), inArray(table.eventId, overEventIds)));
  }
  const others = await tx.$count(
    table,
    and(
      eq(table.userId, userId),
      ne(table.eventId, eventId),
      table === ticketWaits ? not(ticketWaits.stopped) : undefined,
    ),
  );
  if (others >= maxEvents) {
    throw new ConflictError(WISH_ERROR.TOO_MANY, fullMessage);
  }
};
