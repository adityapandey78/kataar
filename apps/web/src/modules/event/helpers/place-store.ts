import type { RoomPlace } from '@kataar/shared';

// So that a buyer who closes the page, or the browser, comes back to the same place. Another account on this device has none.

export interface KeptPlace extends RoomPlace {
  /** The commitment of the draw it is for, once known. Another one means that the queue was started anew. */
  draw?: string;
}

const keyOf = (eventId: string) => `kataar:place:${eventId}`;

export function keepPlace(eventId: string, email: string, place: KeptPlace): void {
  try {
    localStorage.setItem(keyOf(eventId), JSON.stringify({ ...place, email }));
  } catch {
    // Storage may be switched off. Joining again gives the same place.
  }
}

export function keptPlace(eventId: string, email: string): KeptPlace | null {
  try {
    const { email: owner, ...place } = JSON.parse(localStorage.getItem(keyOf(eventId)) ?? '{}') as KeptPlace & { email?: string };
    return owner === email ? place : null;
  } catch {
    return null;
  }
}

export function forgetPlace(eventId: string): void {
  try {
    localStorage.removeItem(keyOf(eventId));
  } catch {
    // Then there was none
  }
}
