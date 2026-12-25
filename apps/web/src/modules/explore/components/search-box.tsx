'use client';
import { useRef, useState } from 'react';
import { MAX_SEARCH } from '@kataar/shared';
import { SuggestField } from '@/common/components/controls';
import { suggestionGroups } from '@/modules/explore/helpers/suggestions';
import { useSuggestions } from '@/modules/explore/hooks/use-suggestions';
import type { Filters } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  /** The chosen one, by the name it has in the title. */
  city: string | null;
  onSearch(q: string): void;
  onFollow(href: string): void;
}

export const SearchBox = ({ filters, city, onSearch, onFollow }: Props) => {
  const form = useRef<HTMLFormElement>(null);
  const [typed, setTyped] = useState(filters.q);
  const [open, setOpen] = useState(false);
  // Changed from outside (Back, "Clear filters"), and not by what was typed here
  const [known, setKnown] = useState(filters.q);
  if (filters.q !== known) {
    setKnown(filters.q);
    setTyped(filters.q);
  }
  const q = typed.trim();
  const answer = useSuggestions(q, city, open);

  const search = (text: string) => {
    setOpen(false);
    if (text === known) {
      return;
    }
    setKnown(text);
    onSearch(text);
  };

  return (
    <search className="explore-search">
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          search(q);
          // Puts the phone's keyboard away, so the results can be seen
          form.current?.querySelector('input')?.blur();
        }}
      >
        <SuggestField
          label="Search"
          placeholder="Artist, event or place"
          maxLength={MAX_SEARCH}
          typed={typed}
          onType={(text) => {
            setTyped(text);
            // An empty box over a list of what stood in it would be a riddle
            if (!text.trim()) {
              search('');
            }
          }}
          onClear={() => {
            setTyped('');
            search('');
          }}
          groups={suggestionGroups(q, answer, filters, city)}
          open={open}
          onOpenChange={setOpen}
          onChoose={(href) => {
            setOpen(false);
            // From here on the box says what the page is about that opens
            setTyped('');
            setKnown('');
            onFollow(href);
          }}
        />
      </form>
    </search>
  );
};
