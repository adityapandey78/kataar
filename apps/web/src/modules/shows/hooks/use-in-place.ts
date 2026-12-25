'use client';
import { useEffect, useEffectEvent, useRef } from 'react';

/** The code of some controls comes after the page. Until the first one is here, the keyboard waits, instead of going to the button at the end. */
const focusFirst = (form: HTMLFormElement) => {
  const go = () => {
    const first = form.querySelector<HTMLElement>('button, input, textarea, [data-coming]');
    const isHere = first !== null && !('coming' in first.dataset);
    // Whoever went somewhere in the meantime stays there
    if (isHere && !form.contains(document.activeElement)) {
      first.focus();
    }
    return isHere;
  };
  if (go()) {
    return;
  }
  const arrival = new MutationObserver(() => go() && arrival.disconnect());
  arrival.observe(form, { childList: true, subtree: true });
  return () => arrival.disconnect();
};

interface Asked {
  /** Grows each time something else on the page asks for the form. */
  asked?: number;
  open(): void;
}

/** What had the keyboard is gone, and nobody has taken it elsewhere in the meantime: saving takes a while, and they may be typing in the next form. */
export const isKeyboardLost = () => document.activeElement === document.body;

/** For words that turn into a form and back. The keyboard follows: into its first field, and back to the button that opened it. */
export const useInPlace = (
  changing: boolean,
  { asked = 0, open }: Asked = { open: () => undefined },
) => {
  const form = useRef<HTMLFormElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasChanging = useRef(false);
  useEffect(() => {
    const goesBack = !changing && wasChanging.current;
    wasChanging.current = changing;
    if (goesBack && isKeyboardLost()) {
      opener.current?.focus();
    }
    if (changing && form.current) {
      return focusFirst(form.current);
    }
  }, [changing]);
  // What was typed in a form that is open already stays
  const answer = useEffectEvent(() => {
    if (form.current) {
      focusFirst(form.current);
    } else {
      open();
    }
  });
  useEffect(() => {
    if (asked > 0) {
      answer();
    }
  }, [asked]);
  return { form, opener };
};
