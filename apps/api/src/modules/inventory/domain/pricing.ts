import { DomainError } from '../../../common/errors/domain-error.js';

export interface PriceLine {
  priceMinor: number;
  currency: string;
  quantity: number;
}

/** Sums in BigInt and refuses totals beyond Number.MAX_SAFE_INTEGER, so money is never rounded. */
export function holdTotal(lines: PriceLine[]): { totalMinor: number; currency: string } {
  const [first] = lines;
  if (!first) throw new DomainError('pricing.empty', 'Nothing to price');
  if (lines.some((line) => line.currency !== first.currency)) {
    throw new DomainError('pricing.mixed_currencies', 'All lines must use one currency');
  }
  const total = lines.reduce((sum, line) => sum + BigInt(line.priceMinor) * BigInt(line.quantity), 0n);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new DomainError('pricing.overflow', 'Total is too large');
  return { totalMinor: Number(total), currency: first.currency };
}
