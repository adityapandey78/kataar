import { type ValueOf, valuesOf } from '@kataar/shared';

/** How a mail server turned one message away. */
export const MAIL_REFUSAL = {
  FOR_GOOD: 'for_good',
  FOR_NOW: 'for_now',
} as const;
export type MailRefusal = ValueOf<typeof MAIL_REFUSAL>;

/** Why a program did not finish. */
export const PROGRAM_FAILURE = {
  /** It ran, and gave the file up. */
  REFUSED: 'refused',
  /** It was ended before it was done: by us, because it took too much memory, or by the machine. */
  STOPPED: 'stopped',
} as const;
export type ProgramFailure = ValueOf<typeof PROGRAM_FAILURE>;

/** Who was paid for tickets. */
export const PAID_TO = {
  KATAAR: 'kataar',
  ORGANIZER: 'organizer',
} as const;
export type PaidTo = ValueOf<typeof PAID_TO>;

/** ffmpeg's names for the readers of MP4 and MOV, and of WebM. */
export const VIDEO_CONTAINER = {
  MOV: 'mov',
  MATROSKA: 'matroska',
} as const;
export type VideoContainer = ValueOf<typeof VIDEO_CONTAINER>;

/** What ffprobe calls the parts of a film. */
export const STREAM_KIND = { VIDEO: 'video', AUDIO: 'audio' } as const;

/** Who a mail goes to: the first word of its kind. */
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
