'use client';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { isFocusLost } from '@/common/helpers/focus';

/** `openRequestCount` grows each time something else on the page asks for the form. */
export const useInlineEdit = (openRequestCount = 0) => {
  const [isOpen, setIsOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const openForm = () => setIsOpen(true);

  useEffect(() => {
    const hasJustClosed = !isOpen && wasOpen.current;
    wasOpen.current = isOpen;
    // Saving takes a while, and by now they may be typing in the next form
    if (hasJustClosed && isFocusLost()) {
      openerRef.current?.focus();
    }
    if (isOpen && formRef.current) {
      return focusFirstField(formRef.current);
    }
  }, [isOpen]);

  // What was typed in a form that is open already stays
  const answerOpenRequest = useEffectEvent(() => {
    if (formRef.current) {
      focusFirstField(formRef.current);
    } else {
      openForm();
    }
  });
  useEffect(() => {
    if (openRequestCount > 0) {
      answerOpenRequest();
    }
  }, [openRequestCount]);

  return { isOpen, openForm, closeForm: () => setIsOpen(false), formRef, openerRef };
};

/** The code of some controls comes after the page. Until the first one is here, the keyboard waits, instead of going to the button at the end. */
const focusFirstField = (form: HTMLFormElement) => {
  const tryToFocus = () => {
    const first = form.querySelector<HTMLElement>('button, input, textarea, [data-coming]');
    const isHere = first !== null && !('coming' in first.dataset);
    // Whoever went somewhere in the meantime stays there
    if (isHere && !form.contains(document.activeElement)) {
      first.focus();
    }
    return isHere;
  };
  if (tryToFocus()) {
    return;
  }
  const arrival = new MutationObserver(() => tryToFocus() && arrival.disconnect());
  arrival.observe(form, { childList: true, subtree: true });
  return () => arrival.disconnect();
};
