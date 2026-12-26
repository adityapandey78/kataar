import { useEffect, useState } from 'react';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { suggestionsQuery } from '@/modules/explore/services/explore-api';
import type { SuggestionsAnswer } from '@/modules/explore/types/explore';

/** Somebody who types fast is asked about once per word, and not once per letter. */
const TYPING_PAUSE_MS = 150;

const NO_SUGGESTIONS: SuggestionsAnswer = {
  query: '',
  suggestions: { city: null, kinds: [], cities: [], events: [], performers: [], stores: [] },
};

/** The last answer stays until the next is there, so that the list does not flicker. */
export const useSuggestions = (
  typed: string,
  city: string | null,
  isOpen: boolean,
): SuggestionsAnswer => {
  const [query, setQuery] = useState<string | null>(null);
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const timer = setTimeout(() => setQuery(typed), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed, isOpen]);
  const { data, error } = useApiQuery(query === null ? null : suggestionsQuery(query, city), {
    keepPrevious: true,
  });
  // Without an answer there is nothing to suggest, and searching still works
  return error ? NO_SUGGESTIONS : (data ?? NO_SUGGESTIONS);
};
