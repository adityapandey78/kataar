import type { Order, Show, Team } from '@/common/types/services';

export interface NeedsYouProps {
  refused: Order[];
  drafts: Show[];
  /** What is ahead. Some of it Kataar may have stopped, or taken off Explore. */
  upcoming: Show[];
  now: string;
  invitations: Team['invitations'];
}
