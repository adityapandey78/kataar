import type { PlacesLeft } from '../constants/event.ts';
import type { ListedEvent } from './store.ts';

/** An event on sale, and the store that sells it. */
export interface DiscoveredEvent extends ListedEvent {
  store: { name: string; slug: string };
  /** A word and not a number: it may be half a minute old, and how much was sold is the organizer's business. */
  left: PlacesLeft;
}

export interface Discovery {
  events: DiscoveredEvent[];
  /** How many match, on all pages together. */
  total: number;
  /** Where anything is on sale, whatever was asked for. */
  cities: string[];
  nextCursor: string | null;
}
