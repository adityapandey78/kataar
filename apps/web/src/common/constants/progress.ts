import type { ValueOf } from '@kataar/shared';

export const TOAST_TONE = {
  DONE: 'done',
  FAILED: 'failed',
  BUSY: 'busy',
} as const;
export type ToastTone = ValueOf<typeof TOAST_TONE>;

export const ACTION_STATE = {
  IDLE: 'idle',
  WORKING: 'working',
  LEAVING: 'leaving',
} as const;

export const UPLOAD_STEP = {
  SENDING: 'sending',
  CHECKING: 'checking',
} as const;

export const PLAYER_STATE = {
  UNTOUCHED: 'untouched',
  LOADING: 'loading',
  PLAYING: 'playing',
  PAUSED: 'paused',
  FAILED: 'failed',
} as const;
export type PlayerState = ValueOf<typeof PLAYER_STATE>;

export const COPY_RESULT = {
  COPIED: 'Copied',
  NOT_COPIED: 'Not copied',
} as const;
export type CopyResult = ValueOf<typeof COPY_RESULT>;

export const BATCH_PHASE = {
  OVER: 'over',
  OPEN: 'open',
  AHEAD: 'ahead',
} as const;
export type BatchPhase = ValueOf<typeof BATCH_PHASE>;

export const PLACE_STATE = {
  SOLD: 'sold',
  HELD: 'held',
  FREE: 'free',
} as const;
export type PlaceState = ValueOf<typeof PLACE_STATE>;

export const WISH_LIST = { SAVED: 'saved', WAITS: 'waits' } as const;
export type WishList = ValueOf<typeof WISH_LIST>;
