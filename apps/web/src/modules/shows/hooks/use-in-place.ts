'use client';
import { useEffect, useRef } from 'react';

/** The code of some controls comes after the page. Until the first one is here, the keyboard waits, instead of going to the button at the end. */
function focusFirst(form: HTMLFormElement) {
  const go = () => {
    const first = form.querySelector<HTMLElement>('button, input, textarea, [data-coming]');
    const isHere = first !== null && !('coming' in first.dataset);
    // Whoever went somewhere in the meantime stays there
    if (isHere && !form.contains(document.activeElement)) first.focus();
    return isHere;
  };
  if (go()) return;
  const arrival = new MutationObserver(() => go() && arrival.disconnect());
  arrival.observe(form, { childList: true, subtree: true });
  return () => arrival.disconnect();
}

/** For words that turn into a form and back. The keyboard follows: into its first field, and back to the button that opened it. */
export function useInPlace(changing: boolean) {
  const form = useRef<HTMLFormElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasChanging = useRef(false);
  useEffect(() => {
    const goesBack = !changing && wasChanging.current;
    wasChanging.current = changing;
    if (goesBack) opener.current?.focus();
    if (changing && form.current) return focusFirst(form.current);
  }, [changing]);
  return { form, opener };
}
