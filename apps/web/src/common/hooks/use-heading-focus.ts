'use client';
import { type RefObject, useEffect, useRef } from 'react';
import { isFocusLost } from '@/common/helpers/focus';

/**
 * What had the focus may be gone with the content before. Then the heading takes it, and says what came instead, unless a new field did.
 * `content` names what the page shows, and is null while nobody knows.
 */
export const useHeadingFocus = (
  content: string | null,
  { preventScroll = false, skipFirst = false } = {},
): RefObject<HTMLHeadingElement | null> => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownRef = useRef(content);
  useEffect(() => {
    const before = shownRef.current;
    shownRef.current = content;
    const isSkipped = before === content || (skipFirst && before === null);
    if (!isSkipped && isFocusLost()) {
      headingRef.current?.focus({ preventScroll });
    }
  }, [content, preventScroll, skipFirst]);
  return headingRef;
};
