import type { ValueOf } from '@kataar/shared';

export const BOT_CHECK_VERDICT = {
  SOLVED: 'solved',
  REFUSED: 'refused',
  NO_ANSWER: 'no_answer',
} as const;
export type BotCheckVerdict = ValueOf<typeof BOT_CHECK_VERDICT>;
