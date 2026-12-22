'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';

/** Whether an element is on screen, so that what moves can rest when nobody sees it. */
export function useVisible<T extends Element>(): [RefObject<T | null>, boolean] {
  const target = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry!.isIntersecting), { threshold: 0.15 });
    if (target.current) observer.observe(target.current);
    return () => observer.disconnect();
  }, []);
  return [target, visible];
}

/** Calls back again and again while `running`. */
export function useEvery(milliseconds: number, running: boolean, callback: () => void) {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => latest.current(), milliseconds);
    return () => clearInterval(timer);
  }, [milliseconds, running]);
}
