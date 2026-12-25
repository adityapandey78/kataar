import type { Ticket } from '@/modules/tickets/types/tickets';

export interface Wallet {
  /** Null while loading. */
  tickets: Ticket[] | null;
  /** They may be out of memory, and one that was bought since is missing. */
  asking: boolean;
  /** Whose they are. */
  email: string | null;
  error: string | null;
  reload(): Promise<void>;
}
