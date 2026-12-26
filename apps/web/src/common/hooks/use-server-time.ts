'use client';
import { useEffect, useRef, useState } from 'react';
import { useInterval } from '@/common/hooks/use-interval';

const SECOND_MS = 1_000;

/** How far this device's clock is behind the server's, from a `now` in an answer that just arrived. */
export const clockOffset = (serverNow: string) => Date.parse(serverNow) - Date.now();

export const useServerTime = (offsetMs: number): number => {
  const [deviceNow, setDeviceNow] = useState(() => Date.now());
  useInterval(SECOND_MS, true, () => setDeviceNow(Date.now()));
  return deviceNow + offsetMs;
};

export const useServerClock = (serverNow: string, isRunning: boolean): number => {
  const [now, setNow] = useState(() => Date.parse(serverNow));
  const offsetRef = useRef(-Infinity);
  useEffect(() => {
    // Every answer is a little old when it arrives, so the quickest one is right, and the clock never jumps back
    offsetRef.current = Math.max(offsetRef.current, clockOffset(serverNow));
  }, [serverNow]);
  useEffect(() => {
    if (!isRunning) {
      return;
    }
    const tick = () => setNow(Date.now() + offsetRef.current);
    tick();
    const timer = setInterval(tick, SECOND_MS);
    return () => clearInterval(timer);
  }, [isRunning]);
  return now;
};

export const secondsUntil = (time: string, now: number) =>
  Math.max(0, Math.ceil((Date.parse(time) - now) / SECOND_MS));
