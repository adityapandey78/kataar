import type { Icon } from '@/common/components/icons';

/** A page that somebody may want who is still typing. */
export interface Suggestion {
  href: string;
  label: string;
  note?: string;
  /** What stands before it: a drawing, or the poster of this event. */
  Icon?: Icon;
  poster?: string;
}

export interface SuggestionGroup {
  title: string;
  /** What its options say themselves is only read out. */
  hideTitle?: boolean;
  options: Suggestion[];
}
