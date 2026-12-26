'use client';
import { useState } from 'react';
import { focusFirstError } from '@/common/helpers/focus';
import type { FieldErrors } from '@/modules/money/types/helpers';

export const useValidatedForm = <T extends object>(
  empty: T,
  findErrors: (form: T) => FieldErrors<T>,
) => {
  const [form, setForm] = useState(empty);
  const [hasTried, setHasTried] = useState(false);
  return {
    form,
    errors: hasTried ? findErrors(form) : {},
    change: (part: Partial<T>) => setForm((typed) => ({ ...typed, ...part })),
    /** True when it can be sent. Otherwise the first field that needs work gets the keyboard. */
    validate: (element: HTMLFormElement): boolean => {
      setHasTried(true);
      const isValid = Object.keys(findErrors(form)).length === 0;
      if (!isValid) {
        // Only after the next drawing is a field marked as invalid
        setTimeout(() => focusFirstError(element));
      }
      return isValid;
    },
  };
};
