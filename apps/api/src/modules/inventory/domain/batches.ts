import { type BatchChange, type BatchTimes as Times, isBatchOpen, isBatchOver, type PriceChange } from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';

export interface BatchTimes {
  /** Null: as soon as the one before is over. */
  opensAt: Date | null;
  /** Null for the last one. */
  endsAt: Date | null;
  /** Since when its tickets are gone. Null while there are some. */
  fullAt: Date | null;
}

export interface Batch extends BatchTimes {
  id: string;
  name: string;
  priceMinor: number;
  /** Null: no number. Always null for the last one. */
  quantity: number | null;
  soldOut: boolean;
  /** Some of its tickets are in holds that ran out and were not given back yet. */
  hasLapsed: boolean;
  /** It is full, and some of its tickets are only held. */
  isHeld: boolean;
}

export type OverBatch = PriceChange['over'][number];

/**
 * Buyers wait until a batch opens. At the door the organizer sells whenever they want, before sales open and between two batches too, at the price of what comes next.
 * `over` are the batches before it.
 */
export function assertBuyersCanHave({ opensAt }: BatchTimes, over: OverBatch[], now: Date): void {
  if (isBatchOpen({ opensAt }, now)) return;
  const some = over.find(({ left }) => left > 0);
  if (some) throw new ConflictError('hold.too_few_in_batch', `There are not that many tickets of "${some.name}" left for one order. Nothing is held yet. Choose fewer, or wait for the next ones.`, { batchId: some.id, left: some.left, opensAt });
  throw new ConflictError('hold.between_batches', 'Nothing is on sale at the moment. The next tickets open a little later.', { opensAt });
}

/**
 * The batch that a type sells from at best, by what one look at the batches says, and those before it. Nothing is locked for it, and it never costs more than what is
 * taken in the end. `isLastTry`: tickets in holds that ran out were taken back already, as far as that worked.
 */
export function bestBatch(batches: Batch[], { now, isLastTry }: { now: Date; isLastTry: boolean }): { batch: Batch; over: OverBatch[] } {
  const from = batches.findIndex((batch) => !isBatchOver({ ...batch, soldOut: batch.soldOut && (isLastTry || !batch.hasLapsed) }, now));
  const over = batches.slice(0, from).map((batch): OverBatch => ({ id: batch.id, name: batch.name, because: hasEnded(batch, now) ? 'ended' : 'sold_out', left: 0 }));
  return { batch: batches[from]!, over };
}

/** Nobody pays more than they have seen without being asked. Who sends no total takes what it costs. */
export function assertPriceSeen(expectedTotalMinor: number | undefined, change: PriceChange): void {
  if (expectedTotalMinor === undefined || change.totalMinor <= expectedTotalMinor) return;
  throw new ConflictError('hold.price_changed', 'These tickets cost more now than when you looked. Nothing is held yet. See the new total, then choose again.', { ...change });
}

const hasEnded = (batch: Times, now: Date) => isBatchOver({ ...batch, soldOut: false }, now);

/**
 * What of each batch of a type can still change (`BATCH_CHANGES`). `isTaken`: somebody has tickets of it. `hasBuyers`: and not only from the door, so it stays for good, also
 * when a ticket of the one before it comes back. One that has ended stays too, or a later end would bring its price back after a dearer one has sold. Of the others only
 * the clock opens one online: the door sells before that, and may even empty it. All before one that stays keep their place.
 */
export function changesOf(batches: readonly (Times & { isTaken: boolean; hasBuyers: boolean })[], salesOpenAt: Date | null, now: Date): BatchChange[] {
  const isSelling = isBatchOpen({ opensAt: salesOpenAt }, now);
  const isOpen = (batch: Times, index: number) => isBatchOpen(batch, now) && batches.slice(0, index).every((before) => isBatchOver(before, now));
  const stays = batches.map((batch, index) => batch.hasBuyers || (isSelling && (hasEnded(batch, now) || isOpen(batch, index))));
  const lastKept = batches.findLastIndex(({ isTaken }, index) => isTaken || stays[index]);
  return stays.map((isAsItWas, index) => {
    if (isAsItWas) return 'nothing';
    return index <= lastKept ? 'times' : 'all';
  });
}

/** How many tickets of a type buyers can have at this moment: of the open batch, and of those that follow it without a wait. */
export function openTickets(batches: Batch[], freeIn: (batch: Batch) => number, now: Date): number {
  let tickets = 0;
  for (const batch of batches) {
    if (isBatchOver(batch, now)) continue;
    if (!isBatchOpen(batch, now)) return tickets;
    if (batch.quantity === null) return Infinity;
    tickets += freeIn(batch);
  }
  return batches.length === 0 ? Infinity : tickets;
}
