'use client';
import { useEffect, useState } from 'react';
import { RESEND_SECONDS } from '@/modules/auth/constants/sign-in';

/** Seconds until another code may be asked for, and a way to start counting. `running` when one has just gone out. */
export const useResendCountdown = (running = false): [secondsLeft: number, start: () => void] => {
  const [left, setLeft] = useState(running ? RESEND_SECONDS : 0);
  useEffect(() => {
    if (left === 0) {
      return;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1_000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, () => setLeft(RESEND_SECONDS)];
};
