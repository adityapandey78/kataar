import type { EventType } from '../constants/event-types.ts';
import type { EventCategory } from '../constants/event.ts';
import type { Language } from '../constants/languages.ts';
import type { TokenPurpose } from '../constants/waiting-room.ts';
import type { Visit } from '../contracts/visit.ts';

/** The type of one value of a constant such as `HOLD_STATUS`. */
export type ValueOf<Constant> = Constant[keyof Constant];

// Written with the web's own crypto, which Node, browsers and edge workers all have.

export interface TokenPayload {
  purpose: TokenPurpose;
  eventId: string;
  buyerId: string;
  /** Order of arrival, in a place. */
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

/** What of a batch decides whether it sells. Moments as they come: from the database, or in an answer of the API. */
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
  /** What an event's own city can say when it is here. */
  places: readonly string[];
  /** Everything that people call it, its places too. */
  names: readonly string[];
}

/** What decides which questions an event is asked. */
export interface EventKind {
  type: EventType | null;
  category: EventCategory;
}

export interface ListingFacts extends Pick<Visit, 'level' | 'weather'> {
  type: EventType | null;
  category: EventCategory;
  suggestedType: string | null;
  hasPoster: boolean;
  /** Letters of its description. */
  aboutLength: number;
  address: string | null;
  /** It has an end that somebody has said, and no form has guessed. */
  endIsSaid: boolean;
  /** An age, or that all may come. */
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
