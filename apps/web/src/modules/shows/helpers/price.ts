import { toBuyerPrice } from '@kataar/shared';
import { formatMoney } from '@/common/helpers/format';

/** The one currency events are priced in here. */
export const CURRENCY = 'INR';
/** One rupee to five lakh, in paise. */
const PRICE = { min: 100, max: 50_000_000 };
export const PRICE_RULE = 'Use ₹0, or a price from ₹1 to ₹5,00,000.';

/** Rupees as typed, in paise; null when it is no price. Read from the text, because decimals of a float drift. */
export const priceToMinor = (typed: string): number | null => {
  const match = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(typed.replaceAll(/[₹,\s]/g, ''));
  if (!match) {
    return null;
  }
  const [, rupees = '', paise = ''] = match;
  const minor = Number(rupees + paise.padEnd(2, '0'));
  return minor === 0 || (minor >= PRICE.min && minor <= PRICE.max) ? minor : null;
};

/** Its place is kept while there is no price yet, or what stands below would jump at the first digit. */
export const buyersPay = (typed: string): string => {
  const minor = priceToMinor(typed);
  return minor ? `Buyers pay ${formatMoney(toBuyerPrice(minor).priceMinor, CURRENCY)}` : '\u00a0';
};

/** The other way round, as someone would type it. */
export const minorToPrice = (minor: number): string => {
  const digits = String(minor).padStart(3, '0');
  const paise = digits.slice(-2);
  return digits.slice(0, -2) + (paise === '00' ? '' : `.${paise}`);
};
