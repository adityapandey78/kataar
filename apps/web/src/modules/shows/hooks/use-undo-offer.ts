'use client';
import { useEffect, useState } from 'react';
import { type Message, toast, withdraw } from '@/common/helpers/toast';

/** Says what one press changed in a form, with a way back. The offer goes when the form is `sent` or left, because then there is nothing to put it back into. */
export const useUndoOffer = (sent = false) => {
  const [about] = useState(() => ({}));
  useEffect(() => {
    if (sent) {
      withdraw(about);
    }
    return () => withdraw(about);
  }, [about, sent]);
  return ({ words, ...rest }: Message) => toast(words, { ...rest, about });
};
