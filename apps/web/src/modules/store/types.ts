import type { ReactNode } from 'react';
import type { Json, StoreHome } from '@kataar/shared';
import type { Viewer } from '@/common/types/viewer';

export type Store = Json<StoreHome>;
export type ListedEvent = Store['events'][number];

export interface ShellProps {
  storeName: string;
  storeSlug: string;
  viewer: Viewer;
  /** Null on the sign-in page itself. */
  signInHref: string | null;
  onSignOut(): void;
  children: ReactNode;
}
