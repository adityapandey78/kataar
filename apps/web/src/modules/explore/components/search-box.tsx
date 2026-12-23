'use client';
import { useEffect, useRef, useState } from 'react';
import { MAX_SEARCH } from '@kataar/shared';
import { SearchField } from '@/common/components/field';

/** Long enough to finish a word, short enough to feel like an answer. */
const PAUSE_MS = 350;

export function SearchBox({ value, onSearch }: { value: string; onSearch(q: string): void }) {
  const box = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(value);
  // Changed from outside (Back, "Clear filters"), and not by what was typed here
  const [known, setKnown] = useState(value);
  if (value !== known) {
    setKnown(value);
    setTyped(value);
  }

  const search = (text: string) => {
    const q = text.trim();
    if (q === known) return;
    setKnown(q);
    onSearch(q);
  };
  const latest = useRef(search);
  useEffect(() => {
    latest.current = search;
  });
  useEffect(() => {
    const timer = setTimeout(() => latest.current(typed), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  return (
    <search className="explore-search">
      <form
        className="relative"
        onSubmit={(event) => {
          event.preventDefault();
          search(typed);
          // Puts the phone's keyboard away, so the results can be seen
          box.current?.blur();
        }}
      >
        <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-4 z-1 size-5 -translate-y-1/2 text-mute" fill="none" stroke="currentColor" strokeWidth="2.25">
          <circle cx="8.5" cy="8.5" r="5.75" />
          <path d="m13 13 5 5" />
        </svg>
        <SearchField
          ref={box}
          hideLabel
          label="Search"
          placeholder="Event, venue, city or organizer"
          maxLength={MAX_SEARCH}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onClear={() => {
            setTyped('');
            search('');
          }}
          className="!pl-12 !text-[1.0625rem] placeholder:text-mute"
        />
      </form>
    </search>
  );
}
