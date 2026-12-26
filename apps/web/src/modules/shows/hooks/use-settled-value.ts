'use client';
import { useEffect, useState } from 'react';

export const useSettledValue = <Value>(value: Value, pauseMs: number): Value => {
  const [settledValue, setSettledValue] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettledValue(value), pauseMs);
    return () => clearTimeout(timer);
  }, [value, pauseMs]);
  return settledValue;
};
