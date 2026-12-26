'use client';
import { useEffect, useRef } from 'react';

export const useInterval = (milliseconds: number, isRunning: boolean, callback: () => void) => {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  });
  useEffect(() => {
    if (!isRunning) {
      return;
    }
    const timer = setInterval(() => callbackRef.current(), milliseconds);
    return () => clearInterval(timer);
  }, [milliseconds, isRunning]);
};
