/** Kataar's booking fee, in basis points (300 = 3%). A buyer pays it on top of the organizer's price. */
export const BOOKING_FEE_BPS = 300;
/** GST on both of Kataar's fees, the buyer's and the organizer's: 18%, as on every online service. */
export const GST_ON_FEES_BPS = 1800;

const BPS = 10_000n;
/** What a rupee of the price costs in fee and GST, out of `WHOLE`. */
const RATE = BigInt(BOOKING_FEE_BPS) * (BPS + BigInt(GST_ON_FEES_BPS));
const WHOLE = BPS * BPS;

/** What a buyer pays on top of one ticket, GST included: rounded once, half up. For several tickets add up each one's, as the buyer does. */
export const bookingFeeOn = (priceMinor: number): number =>
  Number((BigInt(priceMinor) * RATE + WHOLE / 2n) / WHOLE);

/** An organizer's price as a buyer must see it, everywhere and from the first time: in full, with the part of it that is the fee. */
export const toBuyerPrice = (
  priceMinor: number,
): { priceMinor: number; bookingFeeMinor: number } => {
  const bookingFeeMinor = bookingFeeOn(priceMinor);
  return { priceMinor: priceMinor + bookingFeeMinor, bookingFeeMinor };
};

/** The highest organizer's price for which a buyer pays no more than this in full. */
export const maxOrganizerPriceFor = (mostMinor: number): number => {
  // Rounding moves it by less than one
  const above = Number((BigInt(mostMinor) * WHOLE) / (WHOLE + RATE)) + 1;
  return toBuyerPrice(above).priceMinor <= mostMinor ? above : above - 1;
};
