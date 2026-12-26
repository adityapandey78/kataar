import type { ValueOf } from '@kataar/shared';

export const ENTRY_WORD = {
  SIGNED: 'signed',
  LOGGED: 'logged',
} as const;
export type EntryWord = ValueOf<typeof ENTRY_WORD>;
