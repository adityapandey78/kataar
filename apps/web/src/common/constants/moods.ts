import type { ValueOf } from '@kataar/shared';

/** The faces a ticket can make. Only for news about the reader by which nobody loses. */
export const MOOD = {
  JOY: 'joy',
  WELCOME: 'welcome',
  NOD: 'nod',
  SAFE: 'safe',
  FAREWELL: 'farewell',
  PATIENCE: 'patience',
  OOPS: 'oops',
  PITY: 'pity',
} as const;
export type Mood = ValueOf<typeof MOOD>;

/** Money, and what happens to somebody else, get a sign and no face. */
export const SIGN = {
  NOTE: 'note',
  ALERT: 'alert',
  MAIL: 'mail',
  REFUND: 'refund',
  MONEY: 'money',
  SALES: 'sales',
  PERSON: 'person',
  TIME: 'time',
} as const;
export type Sign = ValueOf<typeof SIGN>;
