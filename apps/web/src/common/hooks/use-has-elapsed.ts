'use client';
import { useEffect, useState } from 'react';

export const useHasElapsed = (milliseconds: number, isRunning = true): boolean => {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (!isRunning) {
      return;
    }
    const timer = setTimeout(() => setPassed(true), milliseconds);
    return () => clearTimeout(timer);
  }, [milliseconds, isRunning]);
  return isRunning && passed;
};
