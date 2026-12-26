'use client';
import { useEffect } from 'react';

/** A full page load, so that nothing on the next page remembers what was answered before. */
export const useRedirect = (isDue: boolean, href: string) => {
  useEffect(() => {
    if (isDue) {
      window.location.replace(href);
    }
  }, [isDue, href]);
};
