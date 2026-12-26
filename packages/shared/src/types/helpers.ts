import type { EventType } from '../constants/event-types.ts';
import type { EventCategory } from '../constants/event.ts';
import type { Language } from '../constants/languages.ts';
import type { TokenPurpose } from '../constants/waiting-room.ts';
import type { Visit } from '../contracts/visit.ts';

export type ValueOf<Constant> = Constant[keyof Constant];

// Written with the web's own crypto, which Node, browsers and edge workers all have.

export interface TokenPayload {
  purpose: TokenPurpose;
  eventId: string;
  buyerId: string;
  number: number | null;
  /** In milliseconds since 1970. */
  until: number;
}

export type HmacKey = Awaited<ReturnType<typeof crypto.subtle.importKey>>;

/** `size` is how many had joined when sales opened: the numbers 1 to `size` are drawn, later ones queue behind them. */
export interface Draw {
  seed: string;
  size: number;
}

/** Moments as they come: from the database, or in an answer of the API. */
export interface BatchTimes {
  opensAt: Date | string | null;
  endsAt: Date | string | null;
  soldOut: boolean;
}

/** To a buyer in full, with the fee in it named. To an organizer their own, without one. */
export interface Price {
  priceMinor: number;
  bookingFeeMinor?: number;
}

export interface City {
  name: string;
  state: string;
  places: readonly string[];
  names: readonly string[];
}

export interface EventKind {
  type: EventType | null;
  category: EventCategory;
}

export interface ListingFacts extends Pick<Visit, 'level' | 'weather'> {
  type: EventType | null;
  category: EventCategory;
  suggestedType: string | null;
  hasPoster: boolean;
  aboutLength: number;
  address: string | null;
  /** It has an end that somebody has said, and no form has guessed. */
  endIsSaid: boolean;
  ageIsSaid: boolean;
  languages: Language[];
}

/**
 * What is free for one event: a bit per seat (1 = free; seat 0 in the highest bit of the first byte, as Valkey's
 * SETBIT stores them), places left per standing section, and the batches that have no ticket left.
 */
export interface AvailabilityState {
  seats: Uint8Array;
  places: Record<string, number>;
  fullBatches: string[];
}
