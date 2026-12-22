import type { ReactNode } from 'react';
import type { EventSummary } from '@/common/types/event';
import type { Viewer } from '@/common/types/viewer';

export interface ListedEvent extends EventSummary {
  cheapest: { priceMinor: number; currency: string };
}

export interface Store {
  name: string;
  slug: string;
  events: ListedEvent[];
}

export interface ShellProps {
  storeName: string;
  storeSlug: string;
  viewer: Viewer;
  /** Null on the sign-in page itself. */
  signInHref: string | null;
  onSignOut(): void;
  children: ReactNode;
}
