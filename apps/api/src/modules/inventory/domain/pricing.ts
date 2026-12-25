import { bookingFeeOn, PRICING_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';

export interface PriceLine {
  priceMinor: number;
  currency: string;
  quantity: number;
}

export interface TypeLine extends PriceLine {
  ticketTypeId: string;
}

/** One line for each ticket type, by id: the order in which batches are locked. `lines` are seats and places, at the price of their type. */
export const byTicketType = (lines: TypeLine[]): TypeLine[] => {
  return [...Map.groupBy(lines, ({ ticketTypeId }) => ticketTypeId).values()]
    .map((own) => ({ ...own[0]!, quantity: own.reduce((sum, { quantity }) => sum + quantity, 0) }))
    .toSorted((a, b) => a.ticketTypeId.localeCompare(b.ticketTypeId));
};

/** The organizer's prices, and what a buyer pays on top. Sums in BigInt and refuses more than Number.MAX_SAFE_INTEGER together, so no sum is ever rounded. */
export const holdTotal = (
  lines: PriceLine[],
): {
  totalMinor: number;
  bookingFeeMinor: number;
  currency: string;
} => {
  const [first] = lines;
  if (!first) {
    throw new DomainError(PRICING_ERROR.EMPTY, 'Nothing to price');
  }
  if (lines.some((line) => line.currency !== first.currency)) {
    throw new DomainError(PRICING_ERROR.MIXED_CURRENCIES, 'All lines must use one currency');
  }
  const sumOf = (each: (line: PriceLine) => number) =>
    lines.reduce((sum, line) => sum + BigInt(each(line)) * BigInt(line.quantity), 0n);
  const total = sumOf((line) => line.priceMinor);
  const bookingFee = sumOf((line) => bookingFeeOn(line.priceMinor));
  if (total + bookingFee > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new DomainError(PRICING_ERROR.OVERFLOW, 'Total is too large');
  }
  return {
    totalMinor: Number(total),
    bookingFeeMinor: Number(bookingFee),
    currency: first.currency,
  };
};
