'use client';
import { useEffect } from 'react';
import { SOUND } from '@/common/constants/sounds';
import { playSound } from '@/common/helpers/sound';

export const useTurnSignal = (isCalled: boolean, eventName: string) => {
  useEffect(() => {
    if (!isCalled) {
      return;
    }
    const { title } = document;
    document.title = `Your turn: ${eventName}`;
    playSound(SOUND.BELL);
    return () => {
      document.title = title;
    };
  }, [isCalled, eventName]);
};
