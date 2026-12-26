import type { StoredPlace } from '@/modules/event/types/helpers';

const storageKey = (eventId: string) => `kataar:place:${eventId}`;

export const storePlace = (eventId: string, email: string, place: StoredPlace): void => {
  try {
    localStorage.setItem(storageKey(eventId), JSON.stringify({ ...place, email }));
  } catch {
    // Storage may be switched off. Joining again gives the same place.
  }
};

export const readStoredPlace = (eventId: string, email: string): StoredPlace | null => {
  try {
    const { email: owner, ...place } = JSON.parse(
      localStorage.getItem(storageKey(eventId)) ?? '{}',
    ) as StoredPlace & { email?: string };
    return owner === email ? place : null;
  } catch {
    return null;
  }
};

export const removeStoredPlace = (eventId: string): void => {
  try {
    localStorage.removeItem(storageKey(eventId));
  } catch {
    // Then there was none
  }
};
