'use client';
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { Help as Question } from '@/common/components/icons';
import { placeNote } from '@/common/helpers/place-note';
import '@/common/components/messages.css';

/** A question mark beside a word that needs a sentence. It is pressed and never pointed at, so it works the same under a finger. */
export function Help({ about, children }: { /** With its article: "a payout" */ about: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    // At the icon itself: the button around it is larger, for fingers
    const place = () => placeNote(note.current!, button.current!.firstElementChild!);
    place();
    // Takes the keyboard, so that it is read out. The browser gives it back, and closes it on Escape and on a press beside it
    note.current!.focus({ preventScroll: true });
    const stop = new AbortController();
    for (const moved of ['scroll', 'resize']) window.addEventListener(moved, place, { capture: true, passive: true, signal: stop.signal });
    return () => stop.abort();
  }, [open]);
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-label={`What is ${about}?`} className="help">
        <Question className="size-[1.125rem]" />
      </button>
      <span ref={note} id={id} popover="auto" role="note" tabIndex={-1} className="note help-note" onToggle={(event) => setOpen(event.newState === 'open')}>
        {children}
      </span>
    </>
  );
}
