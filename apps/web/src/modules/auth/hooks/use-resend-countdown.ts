'use client';
import { useEffect, useState } from 'react';

const RESEND_SECONDS = 30;

/** `isCodeSent` when one has just gone out. */
export const useResendCountdown = (
  isCodeSent = false,
): [secondsLeft: number, startCountdown: () => void] => {
  const [secondsLeft, setSecondsLeft] = useState(isCodeSent ? RESEND_SECONDS : 0);
  useEffect(() => {
    if (secondsLeft === 0) {
      return;
    }
    const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1_000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);
  return [secondsLeft, () => setSecondsLeft(RESEND_SECONDS)];
};
