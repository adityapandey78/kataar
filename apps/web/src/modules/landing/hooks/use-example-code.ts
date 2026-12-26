import { useState } from 'react';
import { TICKET_CODE_SECONDS } from '@kataar/shared';
import { useInterval } from '@/common/hooks/use-interval';

export const useExampleCode = (isRunning: boolean) => {
  const [secondsPassed, setSecondsPassed] = useState(0);
  const [screenshotCode, setScreenshotCode] = useState<number | null>(null);
  useInterval(1_000, isRunning, () => setSecondsPassed((seconds) => seconds + 1));

  const code = Math.floor(secondsPassed / TICKET_CODE_SECONDS);
  return {
    code,
    secondsLeft: TICKET_CODE_SECONDS - (secondsPassed % TICKET_CODE_SECONDS),
    screenshotCode,
    isScreenshotOld: screenshotCode !== null && screenshotCode !== code,
    takeScreenshot: () => setScreenshotCode(code),
    dropScreenshot: () => setScreenshotCode(null),
    skipToNextCode: () => setSecondsPassed((code + 1) * TICKET_CODE_SECONDS),
  };
};
