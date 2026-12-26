'use client';
import { type KeyboardEvent, useRef } from 'react';
import { appendDigit } from '@/modules/event/helpers/box-office';
import type { UseNumberKeysOptions } from '@/modules/event/types/hooks';

export const useNumberKeys = ({ maxTickets, isActive, onNumber }: UseNumberKeysOptions) => {
  const digits = useRef('');
  const forgetDigits = () => {
    digits.current = '';
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    const isPlainDigit =
      /^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!isPlainDigit || !isActive) {
      return forgetDigits();
    }
    digits.current = appendDigit(digits.current, event.key, maxTickets);
    onNumber(Number(digits.current));
  };
  return { handleKeyDown, forgetDigits };
};
