'use client';
import { useEffect, useRef } from 'react';
import { parseSearch } from '@/modules/orders/helpers/order-filters';

const TYPING_PAUSE_MS = 350;

export const useOrderSearch = (
  currentSearch: string | null,
  onSearch: (search: string | null) => void,
) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSearch = useRef(currentSearch);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A search that changed without typing: the Back button, a link, or Clear
  useEffect(() => {
    if (currentSearch === lastSearch.current || !inputRef.current) {
      return;
    }
    clearTimeout(timer.current);
    lastSearch.current = currentSearch;
    inputRef.current.value = currentSearch ?? '';
  }, [currentSearch]);

  const searchAfter = (delayMs: number, typed: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      lastSearch.current = parseSearch(typed);
      onSearch(lastSearch.current);
    }, delayMs);
  };
  return {
    inputRef,
    searchAfterPause: (typed: string) => searchAfter(TYPING_PAUSE_MS, typed),
    searchNow: (typed: string) => searchAfter(0, typed),
    clearSearch: () => {
      if (inputRef.current) {
        inputRef.current.value = '';
      }
      searchAfter(0, '');
    },
  };
};
