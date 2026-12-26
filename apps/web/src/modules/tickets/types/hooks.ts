import type { Ticket } from '@/modules/tickets/types/tickets';

export interface StoreTickets {
  /** Null while loading. */
  tickets: Ticket[] | null;
  /** Until this is false the tickets may be out of memory, without one that was bought since. */
  isFetching: boolean;
  email: string | null;
  error: string | null;
  reload(): Promise<void>;
}

export interface CurrentCode {
  /** The QR code as an SVG path on a grid of `size` x `size`. Null while it loads. */
  qr: { path: string; size: number } | null;
  /** Until the next code. Each lasts 30 seconds. */
  secondsLeft: number;
  error: string | null;
}
