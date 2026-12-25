import type { News } from '@/modules/shows/types/helpers';

// Kept here and not in the address, where a link could put any words into the page
let latest: { eventId: string; news: News } | null = null;

export const tell = (eventId: string, news: News) => {
  latest = { eventId, news };
};
export const newsOf = (eventId: string): News | null =>
  latest?.eventId === eventId ? latest.news : null;
export const forget = () => {
  latest = null;
};
