'use client';
import { type RefObject, useEffect, useRef } from 'react';

/** For a part of the page that the address names (`#saved`) and that comes later: the browser looked for it before it was there. */
export const useScrollToHash = (id: string, isShown: boolean): RefObject<HTMLElement | null> => {
  const partRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (isShown && location.hash === `#${id}`) {
      partRef.current?.scrollIntoView();
    }
  }, [isShown, id]);
  return partRef;
};
