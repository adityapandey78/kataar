'use client';
import { useEffect, useState } from 'react';
import { toast, dismissToastsFor } from '@/common/helpers/toast';
import type { ToastContent } from '@/common/types/helpers';

/** The offer goes when the form is `sent` or left, because then there is nothing to put it back into. */
export const useUndoOffer = (sent = false) => {
  const [operation] = useState(() => ({}));
  useEffect(() => {
    if (sent) {
      dismissToastsFor(operation);
    }
    return () => dismissToastsFor(operation);
  }, [operation, sent]);
  return ({ text, ...rest }: ToastContent) => toast(text, { ...rest, operation });
};
