import type { ValueOf } from '@kataar/shared';

/** What somebody at Kataar can type after `pnpm operator`. */
export const OPERATOR_COMMAND = {
  LIST: 'list',
  NUMBERS: 'numbers',
  APPROVE: 'approve',
  NOT_YET: 'not-yet',
  OFF_EXPLORE: 'off-explore',
  ON_EXPLORE: 'on-explore',
  STOP: 'stop',
  OPEN: 'open',
  TAKE_POSTER: 'take-poster',
  TAKE_PICTURE: 'take-picture',
  TAKE_VIDEO: 'take-video',
  TAKE_GREETING: 'take-greeting',
  MOVE: 'move',
  PICK: 'pick',
  UNPICK: 'unpick',
  ANSWER: 'answer',
} as const;
export type OperatorCommandName = ValueOf<typeof OPERATOR_COMMAND>;
