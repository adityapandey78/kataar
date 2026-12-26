'use client';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { focusFirstError } from '@/common/helpers/focus';

export const useTouchedFields = () => {
  const [touchedFields, setTouchedFields] = useState<ReadonlySet<string>>(new Set());
  return {
    isTouched: (field: string) => touchedFields.has(field),
    leaveField: (field: string) =>
      setTouchedFields((fields) => (fields.has(field) ? fields : new Set(fields).add(field))),
    setTouchedFields,
  };
};

export const useShownErrors = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isTouched, leaveField, setTouchedFields } = useTouchedFields();
  return {
    containerRef,
    isTouched,
    leaveField,
    setTouchedFields,
    /** `field` can stand for a whole form. */
    showErrors: (field: string) => {
      flushSync(() => leaveField(field));
      focusFirstError(containerRef.current);
    },
  };
};
