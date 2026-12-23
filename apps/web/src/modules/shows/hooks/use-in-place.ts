'use client';
import { useEffect, useRef } from 'react';

/** For words that turn into a form and back. The keyboard follows: into its first field, and back to the button that opened it. */
export function useInPlace(changing: boolean) {
  const form = useRef<HTMLFormElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasChanging = useRef(false);
  useEffect(() => {
    if (changing) form.current?.querySelector<HTMLElement>('button, input, textarea')?.focus();
    else if (wasChanging.current) opener.current?.focus();
    wasChanging.current = changing;
  }, [changing]);
  return { form, opener };
}
