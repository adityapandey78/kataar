'use client';
import { useCallback, useState } from 'react';
import type { CheckNeeded } from '@kataar/shared';
import { BotCheck } from '@/common/components/bot-check';
import { withBotCheck } from '@/common/helpers/bot-check';
import type { BotCheckProps } from '@/common/types/components';

/** `check` has to be on the page. */
export const useBotCheck = () => {
  const [request, setRequest] = useState<BotCheckProps | null>(null);
  const runWithCheck = useCallback(
    <Answer,>(send: (check?: string) => Promise<Answer>) =>
      withBotCheck(send, (needed: CheckNeeded) =>
        new Promise<string>((onSolved, onUnsolved) =>
          setRequest({ needed, onSolved, onUnsolved }),
        ).finally(() => setRequest(null)),
      ),
    [],
  );
  return { runWithCheck, check: request && <BotCheck {...request} /> };
};
