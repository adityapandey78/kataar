import type { ValueOf } from '@kataar/shared';

export const BUTTON_TONE = {
  PRIMARY: 'rani',
  PLAIN: 'plain',
  QUIET: 'quiet',
  DANGER: 'danger',
} as const;
export type ButtonTone = ValueOf<typeof BUTTON_TONE>;

export const NOTICE_TONE = {
  CALM: 'calm',
  /** They should know this first. */
  CAREFUL: 'careful',
  /** It did not work, and is announced. */
  FAILED: 'failed',
} as const;
export type NoticeTone = ValueOf<typeof NOTICE_TONE>;

/** Why a place is empty. */
export const EMPTY_REASON = {
  NOTHING_YET: 'none',
  NO_MATCH: 'gap',
  ALL_DONE: 'full',
  NOT_ALLOWED: 'rope',
} as const;
export type EmptyReason = ValueOf<typeof EMPTY_REASON>;

/** How large an empty place is set. `page` and `part` are set in display type, `row` like the title of a panel. */
export const EMPTY_SIZE = {
  PAGE: 'page',
  PART: 'part',
  ROW: 'row',
} as const;
export type EmptySize = ValueOf<typeof EMPTY_SIZE>;

export const CARD_SHAPE = {
  STANDING: 'standing',
  LYING: 'lying',
  LARGE: 'large',
  BESIDE: 'beside',
} as const;
export type CardShape = ValueOf<typeof CARD_SHAPE>;

export const TICKET_STOCK = {
  PRINTED: 'printed',
  /** Held, not paid for yet. */
  UNPAID: 'blank',
  CANCELLED: 'void',
} as const;
export type TicketStock = ValueOf<typeof TICKET_STOCK>;

export const POSTER_FACE = {
  FAT: 'fat',
  SLAB: 'slab',
} as const;
export type PosterFace = ValueOf<typeof POSTER_FACE>;

/** `pill` is a compact button for a row of filters. */
export const DROP_LOOK = {
  FIELD: 'field',
  PILL: 'pill',
} as const;
export type DropLook = ValueOf<typeof DROP_LOOK>;

/** What a loader waits in. `code` is the white square of an entry code. */
export const LOADER_BOX = {
  DARK: 'dark',
  CODE: 'code',
} as const;
export type LoaderBox = ValueOf<typeof LOADER_BOX>;

export const BUTTON_SIZE = { SMALL: 'small' } as const;
export type ButtonSize = ValueOf<typeof BUTTON_SIZE>;

export const OPTIONS_LAYOUT = { TILES: 'grid', LIST: 'stack' } as const;
