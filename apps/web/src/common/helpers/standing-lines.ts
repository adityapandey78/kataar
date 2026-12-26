import type { TicketLine } from '@/common/types/event';

export const standingLines = (section: string, quantity: number): TicketLine[] =>
  Array.from({ length: quantity }, () => ({ section, seat: null }));
