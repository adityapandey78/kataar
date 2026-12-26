'use client';
import { useEffect, useRef } from 'react';
import { focusMain, isFocusLost } from '@/common/helpers/focus';

/** When something is taken off a list, its button goes with it, and the keyboard starts again at the top of the page. */
export const useFocusAfterRemoval = (count: number) => {
  const previousCountRef = useRef(0);
  useEffect(() => {
    if (count < previousCountRef.current && isFocusLost()) {
      focusMain();
    }
    previousCountRef.current = count;
  }, [count]);
};
