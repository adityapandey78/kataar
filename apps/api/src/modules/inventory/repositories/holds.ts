import { NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Tx } from '@/common/db/db.js';
import { holds } from '@/common/db/schema/index.js';

export async function findActiveHold(tx: Tx, eventId: string, buyerId: string) {
  const [active] = await tx
    .select({ holdId: holds.id, expiresAt: holds.expiresAt })
    .from(holds)
    .where(and(eq(holds.eventId, eventId), eq(holds.buyerId, buyerId), eq(holds.status, 'active')));
  return active ?? null;
}

export async function hasBoughtInTurn(tx: Tx, eventId: string, buyerId: string, admittedAt: Date): Promise<boolean> {
  const [bought] = await tx
    .select({ id: holds.id })
    .from(holds)
    .where(and(eq(holds.eventId, eventId), eq(holds.buyerId, buyerId), eq(holds.status, 'confirmed'), eq(holds.admittedAt, admittedAt)))
    .limit(1);
  return bought !== undefined;
}

/** Another buyer's hold does not match, so it is "not found" rather than "forbidden": ids reveal nothing. */
export const ownHold = (holdId: string, buyerId: string | null) => and(eq(holds.id, holdId), buyerId === null ? undefined : eq(holds.buyerId, buyerId));

export async function lockHold(tx: Tx, holdId: string, buyerId: string | null) {
  const [hold] = await tx
    .select({
      eventId: holds.eventId,
      buyerId: holds.buyerId,
      status: holds.status,
      admittedAt: holds.admittedAt,
      expiresAt: holds.expiresAt,
      totalMinor: holds.totalMinor,
      currency: holds.currency,
      seatIds: holds.seatIds,
      checkoutId: holds.checkoutId,
    })
    .from(holds)
    .where(ownHold(holdId, buyerId))
    .for('update');
  if (!hold) throw new NotFoundException('Hold not found');
  return hold;
}
