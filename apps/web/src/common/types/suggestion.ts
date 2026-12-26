import type { Picture } from '@kataar/shared';
import type { Icon } from '@/common/components/icons';

export interface Suggestion {
  href: string;
  label: string;
  note?: string;
  Icon?: Icon;
  poster?: { seed: string; picture: Picture | null };
}

export interface SuggestionGroup {
  title: string;
  /** What its options say themselves is only read out. */
  hideTitle?: boolean;
  options: Suggestion[];
}
