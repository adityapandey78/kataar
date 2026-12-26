'use client';
import { type SubmitEvent, useRef, useState } from 'react';
import { MAX_SEARCH } from '@kataar/shared';
import { SuggestField } from '@/common/components/controls';
import { suggestionGroups } from '@/modules/explore/helpers/suggestions';
import { useSuggestions } from '@/modules/explore/hooks/use-suggestions';
import type { SearchBoxProps } from '@/modules/explore/types/components';

export const SearchBox = ({ filters, city, onSearch, onFollow }: SearchBoxProps) => {
  const formRef = useRef<HTMLFormElement>(null);
  const [typed, setTyped] = useState(filters.q);
  const [isOpen, setIsOpen] = useState(false);
  // Changed from outside (Back, "Clear filters"), and not by what was typed here
  const [searched, setSearched] = useState(filters.q);
  if (filters.q !== searched) {
    setSearched(filters.q);
    setTyped(filters.q);
  }
  const query = typed.trim();
  const answer = useSuggestions(query, city, isOpen);

  const search = (text: string) => {
    setIsOpen(false);
    if (text === searched) {
      return;
    }
    setSearched(text);
    onSearch(text);
  };
  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    search(query);
    // Puts the phone's keyboard away, so the results can be seen
    formRef.current?.querySelector('input')?.blur();
  };
  const handleType = (text: string) => {
    setTyped(text);
    // An empty box over a list of what stood in it would be a riddle
    if (!text.trim()) {
      search('');
    }
  };
  const followSuggestion = (href: string) => {
    setIsOpen(false);
    // From here on the box says what the page is about that opens
    setTyped('');
    setSearched('');
    onFollow(href);
  };

  return (
    <search className="explore-search">
      <form ref={formRef} onSubmit={handleSubmit}>
        <SuggestField
          label="Search"
          placeholder="Artist, event or place"
          maxLength={MAX_SEARCH}
          typed={typed}
          onType={handleType}
          onClear={() => handleType('')}
          groups={suggestionGroups(query, answer, filters, city)}
          open={isOpen}
          onOpenChange={setIsOpen}
          onChoose={followSuggestion}
        />
      </form>
    </search>
  );
};
