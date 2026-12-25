'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';

/** Whether an element is on screen, so that what moves can rest when nobody sees it. */
export const useVisible = <T extends Element>(): [RefObject<T | null>, boolean] => {
  const target = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry!.isIntersecting), {
      threshold: 0.15,
    });
    if (target.current) {
      observer.observe(target.current);
    }
    return () => observer.disconnect();
  }, []);
  return [target, visible];
};
