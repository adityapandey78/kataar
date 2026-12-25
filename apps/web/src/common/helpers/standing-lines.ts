import type { TicketLine } from '@/common/types/event';

/** One line per standing place, as tickets are listed. */
export const standingLines = (section: string, quantity: number): TicketLine[] =>
  Array.from({ length: quantity }, () => ({ section, seat: null }));
