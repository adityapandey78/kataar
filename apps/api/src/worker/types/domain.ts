import type { EventType, ReportReason, VideoProblem } from '@kataar/shared';
import type { OrganizerCheckState, ReportAnswer } from '@/common/constants/trust.js';
import type { HdrTransfer, PaidTo } from '@/worker/constants/worker.js';

export interface When {
  startsAt: Date;
  endsAt: Date | null;
  doorsAt: Date | null;
  timezone: string;
}

export interface EmailedBooking {
  to: string;
  organizer: string;
  event: string;
  venue: string;
  city: string | null;
  address: string | null;
  timezone: string;
  startsAt: Date;
  endsAt: Date | null;
  doorsAt: Date | null;
  paidMinor: number;
  bookingFeeMinor: number;
  isEventOff: boolean;
  isGivenBack: boolean;
  currency: string;
  /** Null: the tickets were free. */
  paidTo: PaidTo | null;
  tickets: { section: string; gate: string | null; seat: { row: string; number: number } | null }[];
  ticketsUrl: string;
  /** Null for a pass, which is for several days. */
  calendarUrl: string | null;
  /** A box office buyer has no account to show a code from, so this is what they say at the door. */
  reference: string | null;
}

/** As it is at this moment. */
export interface MailContext {
  /** Without a slash at its end. */
  web: string;
  store: { name: string; slug: string };
  /** Null: the organizer has not said who they are. */
  seller: { legalName: string; phone: string | null; email: string } | null;
  check: { state: OrganizerCheckState; reason: string | null } | null;
  event: {
    id: string;
    name: string;
    type: EventType | null;
    startsAt: Date;
    endsAt: Date | null;
    doorsAt: Date | null;
    timezone: string;
    venue: string;
    onSale: boolean;
    takenOffBecause: string | null;
    stoppedBecause: string | null;
    cancelled: boolean;
  } | null;
  /** Greetings of performers only once buyers see them. */
  videos: { ofEvent: boolean; greetings: { id: string; performer: string }[] };
  /** Of a cancelled event, what they had when that happened. */
  holder: Tickets | null;
  hasAccount: boolean;
  hasPass: boolean;
  /** Null for everybody who is not waiting, and once the places are gone again. */
  waiter: { places: number; stopCode: string } | null;
  /** The new date that this mail is about. The event itself says which one it is by now. */
  move: {
    startsAtBefore: Date;
    holder: Tickets | null;
    /** What of it they can give back themselves, until `returnBy`. Not what they paid to the organizer: only the organizer can send that back. */
    returnable: Tickets | null;
    returnBy: Date;
  } | null;
  report: {
    id: string;
    reason: ReportReason;
    details: string | null;
    email: string | null;
    answer: ReportAnswer | null;
    answerText: string | null;
  } | null;
}

export interface Tickets {
  tickets: number;
  totalMinor: number;
  currency: string;
}

export interface Letter {
  subject: string;
  text: string;
}

export interface Watch {
  since: Date;
  /** The fewest places that were free at any look since then. */
  fewestFree: number;
}

export interface Probe {
  streams?: Stream[];
  format?: { duration?: string };
}

export interface Stream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  color_transfer?: string;
  /** "30000/1001" */
  avg_frame_rate?: string;
  /** Only some kinds of file count them. */
  nb_frames?: string;
  disposition?: { attached_pic?: number };
}

/** `light` when there is more of it than an ordinary screen shows. */
export type Judged =
  | { problem: VideoProblem }
  | { problem: null; picture: number; sound: number | null; light: HdrTransfer | null };
