import type { PublicEventStatus } from '../constants/event.ts';
import type { RoomState } from '../constants/waiting-room.ts';
import type { Draw } from '../types/helpers.ts';

/** The same for everybody who waits, so that one copy of it serves them all. */
export interface RoomView {
  state: RoomState;
  /** Null for a room that was open from the start. */
  opensAt: Date | null;
  /** Everybody up to this position may come in. */
  called: number;
  /** Published before the draw, to check it with afterwards. */
  commitment: string;
  /** Null until sales open. */
  draw: Draw | null;
  now: Date;
}

export interface RoomPass {
  pass: string;
}

export interface RoomPlace {
  place: string;
  /** Order of arrival. Its position follows from the draw. */
  number: number;
}

export interface RoomAdmission {
  admission: string;
  expiresAt: Date;
}

/** How an organizer sees their queue. Counted in people, not in tickets. */
export interface RoomFigures {
  joined: number;
  /** Joined, and not called yet. */
  waiting: number;
  /** Came in when they were called, whether or not they bought. */
  letIn: number;
  /** Choosing seats at this moment. */
  choosing: number;
}

/** What the API tells the gate about an event, through Valkey. */
export interface RoomEvent {
  status: PublicEventStatus;
  /** When sales open, or began to sell the last time: between two batches nothing is on sale, and then the next opening has a draw of its own. */
  opensAt: number | null;
  /** This opening is not the first. Missing in a report by an API from before there were batches. */
  opensAgain?: boolean;
  startsAt: number;
  /** Null, or missing in a report by an API from before events had one: when it starts. */
  salesEndAt?: number | null;
  placesLeft: number;
  /** Null: no limit. Only the API reads it, to turn away whoever has that many before they queue. */
  maxTicketsPerPerson: number | null;
}
