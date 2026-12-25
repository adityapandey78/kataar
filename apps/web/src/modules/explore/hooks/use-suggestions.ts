import { useEffect, useState } from 'react';
import { useAnswer } from '@/common/hooks/use-answer';
import { suggestionsQuestion } from '@/modules/explore/services/explore-api';
import type { SuggestionsAnswer } from '@/modules/explore/types/explore';

/** Somebody who types fast is asked about once per word, and not once per letter. */
const PAUSE_MS = 150;

const NOTHING: SuggestionsAnswer = {
  to: '',
  found: { city: null, kinds: [], cities: [], events: [], performers: [], stores: [] },
};

/** The last answer stays until the next is there, so that the list does not flicker. */
export const useSuggestions = (
  q: string,
  city: string | null,
  wanted: boolean,
): SuggestionsAnswer => {
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) {
      return;
    }
    const timer = setTimeout(() => setAsked(q), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [q, wanted]);
  const { data, error } = useAnswer(asked === null ? null : suggestionsQuestion(asked, city), {
    keep: true,
  });
  // Without an answer there is nothing to suggest, and searching still works
  return error ? NOTHING : (data ?? NOTHING);
};
