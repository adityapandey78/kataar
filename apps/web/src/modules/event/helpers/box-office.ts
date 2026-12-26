import { BUSY_ERROR, PAID_BY, type PaidBy, referenceOf, SECTION_KIND } from '@kataar/shared';
import { MOOD } from '@/common/constants/moods';
import { SOUND } from '@/common/constants/sounds';
import { formatPrice, plural } from '@/common/helpers/format';
import { PAID_BY_NAMES } from '@/common/helpers/order-text';
import { isRefusal, isOutcomeUnknown } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import type { ActionMessages } from '@/common/types/helpers';
import { EMPTY_SELECTION, setQuantity } from '@/modules/event/helpers/selection';
import type { HeldTickets, Selection } from '@/modules/event/types/helpers';
import type { Till } from '@/modules/event/types/services';

const removeBookingFee = <Priced extends { priceMinor: number; bookingFeeMinor: number }>(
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
export const toBoxOfficePrices = (event: EventDetails): EventDetails => ({
  ...event,
  salesOpenAt: null,
  sections: event.sections.map(removeBookingFee),
  batches: event.batches.map((batch) => ({ ...removeBookingFee(batch), opensAt: null })),
});

/** Digits typed one after another are one number, as long as so many can be sold at once. Otherwise the last one begins a new number. */
export const appendDigit = (typed: string, digit: string, maxTickets: number): string => {
  const longerNumber = typed + digit;
  if (Number(longerNumber) <= maxTickets) {
    return longerNumber;
  }
  return Number(digit) <= maxTickets ? digit : typed;
};

/** With one kind of place nobody has to choose it, so a sale begins with one ticket. With several, a ticket that nobody asked for would be sold along. */
export const createInitialSelection = ({
  sections,
  maxTicketsPerHold,
}: Pick<EventDetails, 'sections' | 'maxTicketsPerHold'>): Selection => {
  const [firstSection, secondSection] = sections;
  const isOnlyOne = firstSection && !secondSection;
  return isOnlyOne && firstSection.kind === SECTION_KIND.GENERAL_ADMISSION
    ? setQuantity(EMPTY_SELECTION, firstSection.id, 1, maxTicketsPerHold)
    : EMPTY_SELECTION;
};

export const formatPayment = (
  { totalMinor, currency }: Pick<HeldTickets, 'totalMinor' | 'currency'>,
  paidBy: PaidBy,
): string =>
  paidBy === PAID_BY.FREE || totalMinor === 0
    ? 'Free'
    : `${formatPrice(totalMinor, currency)}, ${paidBy === PAID_BY.UPI ? 'UPI' : PAID_BY_NAMES[paidBy].toLowerCase()}`;

export const heldAtDoorMessages = (count: number): ActionMessages => ({
  success: {
    text: `${plural(count, 'ticket')} held`,
    screenReaderText: `${plural(count, 'ticket')} held. Take the payment, then press Sell.`,
    icon: MOOD.SAFE,
  },
  failure: { text: 'Nothing is held yet', icon: MOOD.PITY },
  unknownOutcome: {
    text: 'We could not tell if the tickets are held',
    reason: 'We could not tell whether they are held. Press again: they are not held twice.',
  },
});

/** The answer is how it was paid, which the first try has decided. */
export const soldMessages = (
  held: HeldTickets,
  buyerEmail: string | null,
): ActionMessages<PaidBy> => ({
  success: (paidBy) => ({
    text: `Sold: ${plural(held.lines.length, 'ticket')}, ${formatPayment(held, paidBy)}`,
    screenReaderText: `Sold. ${plural(held.lines.length, 'ticket')}, ${formatPayment(held, paidBy)}. Order ${referenceOf(held.id)}.${buyerEmail ? ` The ticket goes to ${buyerEmail}.` : ''}`,
    sound: SOUND.HOLD,
  }),
  failure: 'Not sold',
  unknownOutcome: {
    text: 'We could not tell if it was sold',
    reason:
      'It may be sold already. Press Ask again before you do anything else: nothing is sold twice.',
  },
});

/** Whether a sale may have happened after this try, if it may have before it. Only a refusal that is about the sale itself says that it has not. */
export const mayBeSold = (failure: unknown, mayHaveBeenSold: boolean): boolean => {
  if (isOutcomeUnknown(failure)) {
    return true;
  }
  const isAboutTheSale =
    isRefusal(failure) && ![401, 403].includes(failure.status) && failure.code !== BUSY_ERROR.RETRY;
  return mayHaveBeenSold && !isAboutTheSale;
};

export const releaseMessages = (count: number): ActionMessages => ({
  success: { text: `${plural(count, 'ticket')} let go`, icon: MOOD.FAREWELL },
  failure: 'Still held',
  unknownOutcome: {
    text: 'We could not tell if they were let go',
    reason:
      'We could not tell whether they were let go. If not, they go back on sale by themselves in a few minutes.',
  },
});

/** What has to lie in the till, and in the bank. One line for each currency and way to pay. */
export const netTakings = ({ soldMinor, returnedMinor }: Till['ways'][number]): number =>
  soldMinor - returnedMinor;
