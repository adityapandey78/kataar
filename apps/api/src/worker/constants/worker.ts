import { type ValueOf, valuesOf } from '@kataar/shared';

export const MAIL_REFUSAL = {
  FOR_GOOD: 'for_good',
  FOR_NOW: 'for_now',
} as const;
export type MailRefusal = ValueOf<typeof MAIL_REFUSAL>;

export const PROGRAM_FAILURE = {
  /** It ran, and gave the file up. */
  REFUSED: 'refused',
  /** It was ended before it was done: by us, because it took too much memory, or by the machine. */
  STOPPED: 'stopped',
} as const;
export type ProgramFailure = ValueOf<typeof PROGRAM_FAILURE>;

export const PAID_TO = {
  KATAAR: 'kataar',
  ORGANIZER: 'organizer',
} as const;
export type PaidTo = ValueOf<typeof PAID_TO>;

export const VIDEO_CONTAINER = {
  MOV: 'mov',
  MATROSKA: 'matroska',
} as const;
export type VideoContainer = ValueOf<typeof VIDEO_CONTAINER>;

export const STREAM_KIND = { VIDEO: 'video', AUDIO: 'audio' } as const;

export const MAIL_RECIPIENT = {
  KATAAR: 'kataar',
  REPORTER: 'report',
  TICKET_HOLDER: 'holder',
  WAITING_BUYER: 'waiter',
} as const;

/** More light than an ordinary screen shows, as ffprobe names it: HLG, as phones film, and PQ. */
export const HDR_TRANSFER = { HLG: 'arib-std-b67', PQ: 'smpte2084' } as const;
export type HdrTransfer = ValueOf<typeof HDR_TRANSFER>;
export const HDR_TRANSFERS = valuesOf(HDR_TRANSFER);
