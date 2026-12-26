'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';

export const useVisible = <T extends Element>(): [ref: RefObject<T | null>, isVisible: boolean] => {
  const ref = useRef<T>(null);
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry!.isIntersecting), {
      threshold: 0.15,
    });
    if (ref.current) {
      observer.observe(ref.current);
    }
    return () => observer.disconnect();
  }, []);
  return [ref, isVisible];
};
