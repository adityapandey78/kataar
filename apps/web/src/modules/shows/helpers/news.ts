/** What saving an event led to, said on the event's own page. */
export type News =
  { kind: 'draft' | 'changed' | 'on_sale' } | { kind: 'not_on_sale'; error: unknown };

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
