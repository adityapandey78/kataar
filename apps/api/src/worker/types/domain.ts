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
  /** All that the buyer paid, and which part of it was Kataar's. */
  paidMinor: number;
  bookingFeeMinor: number;
  /** The organizer has called off the whole event, and not only refunded this order. */
  isEventOff: boolean;
  /** Its buyer has given it back, and nobody else decided it. */
  isGivenBack: boolean;
  currency: string;
  /** Null: the tickets were free. */
  paidTo: PaidTo | null;
  tickets: { section: string; gate: string | null; seat: { row: string; number: number } | null }[];
  ticketsUrl: string;
  /** Opens the calendar of a phone or a computer. Null for a pass, which is for several days. */
  calendarUrl: string | null;
  /** Set for a sale at the box office. Its buyer has no account to show a code from, so this is what they say at the door. */
  reference: string | null;
}

/** What a mail about Explore, a report, stopped sales or places that came back is written from, as it is at this moment. */
export interface MailContext {
  /** Where the storefront is, without a slash at its end. */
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
    /** Its organizer has called it off. */
    cancelled: boolean;
  } | null;
  /** What the event shows that moves, for whoever has to look at it. Greetings of performers only once buyers see them. */
  videos: { ofEvent: boolean; greetings: { id: string; performer: string }[] };
  /** What this person has for the event. Of one that is cancelled, what they had when that happened. */
  holder: Tickets | null;
  /** Without one they bought at the box office: they paid there, and have no page of ours with their tickets. */
  hasAccount: boolean;
  /** They have a ticket for all dates of its series. */
  hasPass: boolean;
  /** Null for everybody who is not waiting, and once the places are gone again. */
  waiter: { places: number; stopCode: string } | null;
  /** The new date that this mail is about. The event itself says which one it is by now. */
  move: {
    startsAtBefore: Date;
    /** What they had begun to buy before the move. */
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
  least: number;
}

/** The part of ffprobe's answer that we ask for. */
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

/** Which tracks to use. `light` when there is more of it than an ordinary screen shows. */
export type Judged =
  | { problem: VideoProblem }
  | { problem: null; picture: number; sound: number | null; light: HdrTransfer | null };
