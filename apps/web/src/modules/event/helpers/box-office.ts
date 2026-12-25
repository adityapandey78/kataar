import { BUSY_ERROR, PAID_BY, type PaidBy, referenceOf, SECTION_KIND } from '@kataar/shared';
import { MOOD } from '@/common/constants/moods';
import { SOUND } from '@/common/constants/sounds';
import { formatPrice, plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import { PAID_BY_NAMES } from '@/common/helpers/order-words';
import { isRefusal, isUnanswered } from '@/common/services/api';
import type { EventDetails, TicketLine } from '@/common/types/event';
import { EMPTY_SELECTION, type Selection, setQuantity } from '@/modules/event/helpers/selection';
import type { DoorHold, Till } from '@/modules/event/services/box-office-api';

/** What is held for whoever stands at the door. */
export interface Held extends DoorHold {
  lines: TicketLine[];
}

const ownPrice = <Priced extends { priceMinor: number; bookingFeeMinor: number }>(
  priced: Priced,
): Priced => ({
  ...priced,
  priceMinor: priced.priceMinor - priced.bookingFeeMinor,
  bookingFeeMinor: 0,
});

/**
 * Buyers read prices with Kataar's booking fee. Whoever pays at the door pays the organizer, and only the organizer's price. Nor does anybody wait there
 * for sales or the next batch to open: the first batch that is not over sells.
 */
export const atTheDoor = (event: EventDetails): EventDetails => ({
  ...event,
  salesOpenAt: null,
  sections: event.sections.map(ownPrice),
  batches: event.batches.map((batch) => ({ ...ownPrice(batch), opensAt: null })),
});

/** Digits typed one after another are one number, as long as so many can be sold at once. Otherwise the last one begins a new number. */
export const typeDigit = (before: string, digit: string, most: number): string => {
  const longer = before + digit;
  if (Number(longer) <= most) {
    return longer;
  }
  return Number(digit) <= most ? digit : before;
};

/** With one kind of place nobody has to choose it, so a sale begins with one ticket. With several, a ticket that nobody asked for would be sold along. */
export const firstPick = ({
  sections,
  maxTicketsPerHold,
}: Pick<EventDetails, 'sections' | 'maxTicketsPerHold'>): Selection => {
  const [only, another] = sections;
  return only && !another && only.kind === SECTION_KIND.GENERAL_ADMISSION
    ? setQuantity(EMPTY_SELECTION, only.id, 1, maxTicketsPerHold)
    : EMPTY_SELECTION;
};

/** In cash, or for nothing. */
export const takenInWords = (
  { totalMinor, currency }: Pick<Held, 'totalMinor' | 'currency'>,
  paidBy: PaidBy,
): string =>
  paidBy === PAID_BY.FREE || totalMinor === 0
    ? 'Free'
    : `${formatPrice(totalMinor, currency)}, ${paidBy === PAID_BY.UPI ? 'UPI' : PAID_BY_NAMES[paidBy].toLowerCase()}`;

export const heldAtDoorSays = (count: number): Says => ({
  done: {
    words: `${plural(count, 'ticket')} held`,
    spoken: `${plural(count, 'ticket')} held. Take the payment, then press Sell.`,
    mark: MOOD.SAFE,
  },
  failed: { words: 'Nothing is held yet', mark: MOOD.PITY },
  unsure: {
    words: 'We could not tell if the tickets are held',
    reason: 'We could not tell whether they are held. Press again: they are not held twice.',
  },
});

/** The answer is how it was paid, which the first try has decided. */
export const soldSays = (held: Held, buyerEmail: string | null): Says<PaidBy> => ({
  done: (paidBy) => ({
    words: `Sold: ${plural(held.lines.length, 'ticket')}, ${takenInWords(held, paidBy)}`,
    spoken: `Sold. ${plural(held.lines.length, 'ticket')}, ${takenInWords(held, paidBy)}. Order ${referenceOf(held.id)}.${buyerEmail ? ` The ticket goes to ${buyerEmail}.` : ''}`,
    sound: SOUND.HOLD,
  }),
  failed: 'Not sold',
  unsure: {
    words: 'We could not tell if it was sold',
    reason:
      'It may be sold already. Press Ask again before you do anything else: nothing is sold twice.',
  },
});

/** Whether a sale may have happened after this try, if it may have before it. Only a refusal that is about the sale itself says that it has not. */
export const mayBeSold = (failure: unknown, before: boolean): boolean => {
  if (isUnanswered(failure)) {
    return true;
  }
  return (
    before &&
    !(
      isRefusal(failure) &&
      ![401, 403].includes(failure.status) &&
      failure.code !== BUSY_ERROR.RETRY
    )
  );
};

export const letGoSays = (count: number): Says => ({
  done: { words: `${plural(count, 'ticket')} let go`, mark: MOOD.FAREWELL },
  failed: 'Still held',
  unsure: {
    words: 'We could not tell if they were let go',
    reason:
      'We could not tell whether they were let go. If not, they go back on sale by themselves in a few minutes.',
  },
});

/** What has to lie in the till, and in the bank. One line for each currency and way to pay. */
export const inTill = ({ soldMinor, returnedMinor }: Till['ways'][number]): number =>
  soldMinor - returnedMinor;
