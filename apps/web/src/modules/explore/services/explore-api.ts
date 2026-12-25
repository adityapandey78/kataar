import { HTTP_METHOD, type Json, type Suggestions } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { Results, SuggestionsAnswer } from '@/modules/explore/types/explore';

/** The pages after the one the server drew. `drawnAt`: its `now`, so that a list that was drawn anew does not go on with old pages and old prices. */
export const resultsQuestion = (query: string, drawnAt: string) => ({
  key: ['explore', query, drawnAt],
  ask: (cursor: string | null) =>
    api<Results>(HTTP_METHOD.GET, `/v1/discover?${query}${cursor ? `&cursor=${cursor}` : ''}`),
});

export const suggestionsQuestion = (q: string, city: string | null) => ({
  key: ['suggestions', q, city],
  ask: async (): Promise<SuggestionsAnswer> => ({
    to: q,
    found: await api<Json<Suggestions>>(
      HTTP_METHOD.GET,
      `/v1/discover/suggestions?${new URLSearchParams({ q, ...(city && { city }) })}`,
    ),
  }),
});
