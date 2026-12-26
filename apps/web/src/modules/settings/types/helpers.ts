import type { ActivityEntry } from '@/modules/settings/types/services';

export interface LinkedName {
  name: string;
  href?: string;
}

export type Sentence = (string | LinkedName)[];

/** What nobody wrote down reads as an empty text or 0. */
export interface ActivityFacts {
  target: LinkedName;
  details: ActivityEntry['metadata'];
  isAboutSelf: boolean;
  text(key: string): string;
  count(key: string): number;
  named(key: string): LinkedName;
  role(key: string): string;
  /** Of `amountMinor`, unless another key is given. */
  money(key?: string): string;
}

export type SentenceWriter = (facts: ActivityFacts) => Sentence;

export interface StatusText {
  text: string;
  needsAttention: boolean;
}

export interface WebhookErrors {
  url?: string;
  events?: string;
}
