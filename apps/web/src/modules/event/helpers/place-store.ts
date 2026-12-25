import type { KeptPlace } from '@/modules/event/types/helpers';

const keyOf = (eventId: string) => `kataar:place:${eventId}`;

export const keepPlace = (eventId: string, email: string, place: KeptPlace): void => {
  try {
    localStorage.setItem(keyOf(eventId), JSON.stringify({ ...place, email }));
  } catch {
    // Storage may be switched off. Joining again gives the same place.
  }
};

export const keptPlace = (eventId: string, email: string): KeptPlace | null => {
  try {
    const { email: owner, ...place } = JSON.parse(
      localStorage.getItem(keyOf(eventId)) ?? '{}',
    ) as KeptPlace & { email?: string };
    return owner === email ? place : null;
  } catch {
    return null;
  }
};

export const forgetPlace = (eventId: string): void => {
  try {
    localStorage.removeItem(keyOf(eventId));
  } catch {
    // Then there was none
  }
};
