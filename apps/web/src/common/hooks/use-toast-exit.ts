'use client';
import { type FocusEvent, type RefObject, useEffect, useRef } from 'react';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { prefersReducedMotion } from '@/common/helpers/motion';
import { collapseToast, dismissToast } from '@/common/helpers/toast';
import type { Toast } from '@/common/types/helpers';

const SLIDE_OUT_MS = 160;
const TEAR_OFF_MS = 200;
/** What lies above a toast and closes first. */
const OPEN_OVERLAY = 'dialog:modal, [popover]:popover-open, [data-over]';

/** The caller takes it back afterwards: the toast is still here if it was written on meanwhile. */
const playExit = async (element: HTMLElement | null, transform: string, timing: EffectTiming) => {
  const animation = element?.animate(
    { transform, opacity: 0 },
    { ...timing, duration: prefersReducedMotion() ? 0 : timing.duration, fill: 'forwards' },
  );
  await animation?.finished.catch(() => undefined);
  return animation;
};

/** The keyboard goes back to where it was before it came to the toast. */
export const useToastExit = (toast: Toast, tornAtRef: RefObject<DOMRect | null>) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const stubRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const focusedBeforeRef = useRef<EventTarget | null>(null);

  const rememberFocus = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      focusedBeforeRef.current = event.relatedTarget;
    }
  };

  const returnFocus = () => {
    const hasFocus = cardRef.current?.contains(document.activeElement);
    if (hasFocus && focusedBeforeRef.current instanceof HTMLElement) {
      focusedBeforeRef.current.focus({ preventScroll: true });
    }
  };

  const slideOut = async (transform = 'translateY(var(--from))') => {
    returnFocus();
    const animation = await playExit(cardRef.current, transform, {
      duration: SLIDE_OUT_MS,
      easing: 'ease-out',
    });
    dismissToast(toast);
    animation?.cancel();
  };

  const tearOff = async () => {
    const animation = await playExit(bodyRef.current, 'translate(1.25rem, 0.5rem) rotate(3deg)', {
      duration: TEAR_OFF_MS,
      easing: 'ease-in',
    });
    tornAtRef.current = stubRef.current?.getBoundingClientRect() ?? null;
    collapseToast(toast);
    animation?.cancel();
  };

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      const isEscape = event.key === KEYBOARD_KEY.ESCAPE && !event.defaultPrevented;
      if (!isEscape || document.querySelector(OPEN_OVERLAY)) {
        return;
      }
      returnFocus();
      dismissToast(toast);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  });

  return { cardRef, stubRef, bodyRef, rememberFocus, returnFocus, slideOut, tearOff };
};
