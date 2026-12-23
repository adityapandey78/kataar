'use client';
import { useEffect } from 'react';
import { useEvery } from '@/common/hooks/use-every';

export const REFRESH_MS = 15_000;

/** Asks again while someone is looking, and at once when they come back to the tab. */
export function useRefresh(reload: () => unknown, { every = REFRESH_MS, running = true } = {}) {
  useEvery(every, running, () => {
    if (document.visibilityState === 'visible') reload();
  });
  useEffect(() => {
    if (!running) return;
    const back = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [reload, running]);
}
