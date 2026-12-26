import type { MadeUp } from '../constants/demo.ts';

const hex = (value: number, length: number) => value.toString(16).padStart(length, '0');

/** Spread out, because people read the last eight characters as the number of their order. An odd factor, so that no two are the same. */
const spread = (n: number): number => Math.imul(n, 0x9e3779b1) >>> 0;

/** Always the same for the same, so nobody has to remember which id something was given. */
export const idFor = (kind: MadeUp, n: number, item = 0): string =>
  `${kind}-${hex(item, 4)}-4000-8000-${hex(spread(n), 12)}`;

export const seatId = (kind: MadeUp, index: number): string =>
  `${kind}-0000-4000-8000-${hex(index, 12)}`;

/** Null for what is no seat of ours. */
export const seatIndexOf = (kind: MadeUp, id: unknown): number | null =>
  typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) && id.startsWith(kind)
    ? parseInt(id.slice(-12), 16)
    : null;
