'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '@/common/services/api';

/** Something a page shows and may need again after changing it. `load` must keep its identity between renders. */
export function useLoaded<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(0);

  const reload = useCallback(() => {
    // Answers can overtake each other; only the newest question counts
    const question = ++asked.current;
    return load().then(
      (loaded) => {
        if (question !== asked.current) return;
        setData(loaded);
        setError(null);
      },
      (failure: unknown) => {
        if (question === asked.current) setError(messageOf(failure));
      },
    );
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, reload };
}
