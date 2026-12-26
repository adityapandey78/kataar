import type { SaveOutcome } from '@/modules/shows/types/helpers';

// Kept here and not in the address, where a link could put any words into the page
let latest: { eventId: string; outcome: SaveOutcome } | null = null;

export const rememberSaveOutcome = (eventId: string, outcome: SaveOutcome) => {
  latest = { eventId, outcome };
};
export const readSaveOutcome = (eventId: string): SaveOutcome | null =>
  latest?.eventId === eventId ? latest.outcome : null;
export const forgetSaveOutcome = () => {
  latest = null;
};
