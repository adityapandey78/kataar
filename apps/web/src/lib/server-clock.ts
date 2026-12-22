'use client';
import { useEffect, useState } from 'react';

/** How far this device's clock is behind the server's, from a `now` in an answer that just arrived. */
export const clockOffset = (serverNow: string) => Date.parse(serverNow) - Date.now();

/** The server's time, updated every second. */
export function useServerTime(offsetMs: number): number {
  const [deviceNow, setDeviceNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setDeviceNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return deviceNow + offsetMs;
}

export const secondsUntil = (time: string, now: number) => Math.max(0, Math.ceil((Date.parse(time) - now) / 1000));
