import { useEffect, useState } from 'react';
import type { Json, Suggestions } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { SuggestionsAnswer } from '@/modules/explore/types';

/** Somebody who types fast is asked about once per word, and not once per letter. */
const PAUSE_MS = 150;

const NOTHING: Json<Suggestions> = { city: null, kinds: [], cities: [], events: [], performers: [], stores: [] };

/** The last answer stays until the next is there, so that the list does not flicker. */
export function useSuggestions(q: string, city: string | null, wanted: boolean): SuggestionsAnswer {
  const [answer, setAnswer] = useState<SuggestionsAnswer>({ to: '', found: NOTHING });
  useEffect(() => {
    if (!wanted) return;
    let isLatest = true;
    const say = (found: Json<Suggestions>) => isLatest && setAnswer({ to: q, found });
    const timer = setTimeout(() => {
      // Without an answer there is nothing to suggest, and searching still works
      api<Json<Suggestions>>('GET', `/v1/discover/suggestions?${new URLSearchParams({ q, ...(city && { city }) })}`).then(say, () => say(NOTHING));
    }, PAUSE_MS);
    return () => {
      isLatest = false;
      clearTimeout(timer);
    };
  }, [q, city, wanted]);
  return answer;
}
