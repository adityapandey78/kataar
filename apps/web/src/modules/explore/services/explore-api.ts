import type { Json, Suggestions } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { Results, SuggestionsAnswer } from '@/modules/explore/types';

/** The pages after the one the server drew. `after`: where that one ended, so that a list that has changed since is not continued with the old pages. */
export const resultsQuestion = (query: string, after: string | null) => ({
  key: ['explore', query, after],
  ask: (cursor: string | null) => api<Results>('GET', `/v1/discover?${query}${cursor ? `&cursor=${cursor}` : ''}`),
});

export const suggestionsQuestion = (q: string, city: string | null) => ({
  key: ['suggestions', q, city],
  ask: async (): Promise<SuggestionsAnswer> => ({ to: q, found: await api<Json<Suggestions>>('GET', `/v1/discover/suggestions?${new URLSearchParams({ q, ...(city && { city }) })}`) }),
});
