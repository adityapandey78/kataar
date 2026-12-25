import type { ValueOf } from '@kataar/shared';

/** Buyers sign in and organizers log in, and each reads the word of the page they are on. */
export const ENTRY_WORD = {
  SIGNED: 'signed',
  LOGGED: 'logged',
} as const;
export type EntryWord = ValueOf<typeof ENTRY_WORD>;
