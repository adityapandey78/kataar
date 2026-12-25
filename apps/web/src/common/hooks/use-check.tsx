'use client';
import { useCallback, useState } from 'react';
import type { CheckNeeded } from '@kataar/shared';
import { Check } from '@/common/components/check';
import { withCheck } from '@/common/helpers/check';
import type { CheckProps } from '@/common/types/components';

/** `passing` sends a request, and lets the browser solve the check for bots when the API wants it. `check` has to be on the page. */
export const useCheck = () => {
  const [asked, setAsked] = useState<CheckProps | null>(null);
  const passing = useCallback(
    <Answer,>(send: (check?: string) => Promise<Answer>) =>
      withCheck(send, (needed: CheckNeeded) =>
        new Promise<string>((onSolved, onUnsolved) =>
          setAsked({ needed, onSolved, onUnsolved }),
        ).finally(() => setAsked(null)),
      ),
    [],
  );
  return { passing, check: asked && <Check {...asked} /> };
};
