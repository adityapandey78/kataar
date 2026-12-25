'use client';
import { useEffect, useRef, useState } from 'react';

/** How far this device's clock is behind the server's, from a `now` in an answer that just arrived. */
export const clockOffset = (serverNow: string) => Date.parse(serverNow) - Date.now();

/** The server's time, updated every second. */
export const useServerTime = (offsetMs: number): number => {
  const [deviceNow, setDeviceNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setDeviceNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return deviceNow + offsetMs;
};

/** The same for a page that is told `now` again and again, and is first drawn on the server. Stands still unless `running`. */
export const useServerClock = (serverNow: string, running: boolean): number => {
  const [now, setNow] = useState(() => Date.parse(serverNow));
  const offset = useRef(-Infinity);
  useEffect(() => {
    // Every answer is a little old when it arrives, so the quickest one is right, and the clock never jumps back
    offset.current = Math.max(offset.current, clockOffset(serverNow));
  }, [serverNow]);
  useEffect(() => {
    if (!running) {
      return;
    }
    const tick = () => setNow(Date.now() + offset.current);
    tick();
    const timer = setInterval(tick, 1_000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
};

export const secondsUntil = (time: string, now: number) =>
  Math.max(0, Math.ceil((Date.parse(time) - now) / 1000));
