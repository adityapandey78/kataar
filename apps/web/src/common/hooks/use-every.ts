'use client';
import { useEffect, useRef } from 'react';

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
