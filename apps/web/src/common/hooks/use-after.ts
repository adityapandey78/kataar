'use client';
import { useEffect, useState } from 'react';

/** Whether something has been on screen for so long. */
export const useAfter = (milliseconds: number, running = true): boolean => {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = setTimeout(() => setPassed(true), milliseconds);
    return () => clearTimeout(timer);
  }, [milliseconds, running]);
  return running && passed;
};
