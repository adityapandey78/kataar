'use client';
import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { MarkIcon } from '@/common/components/moods';
import { ToastCard } from '@/common/components/toast-card';
import { MOOD } from '@/common/constants/moods';
import { TOAST_TONE } from '@/common/constants/progress';
import { prefersReducedMotion } from '@/common/helpers/motion';
import {
  getToasts,
  restoreSavedToast,
  restoreToasts,
  saveToastForNextPage,
  subscribeToToasts,
} from '@/common/helpers/toast';
import type { Toast } from '@/common/types/helpers';
import '@/common/components/messages.css';

const NO_TOASTS: readonly Toast[] = [];
const MOVE_TO_EDGE_MS = 320;
/** As `--ease-in-out`. */
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';

const subscribeToVisibility = (notify: () => void): (() => void) => {
  document.addEventListener('visibilitychange', notify);
  return () => document.removeEventListener('visibilitychange', notify);
};

const useIsPageHidden = (): boolean =>
  useSyncExternalStore(
    subscribeToVisibility,
    () => document.hidden,
    () => false,
  );

/** It outlives the page, and comes first for the keyboard. */
export const Toasts = () => {
  const toasts = useSyncExternalStore(subscribeToToasts, getToasts, () => NO_TOASTS);
  const topToast = toasts.find((toast) => !toast.isCollapsed);
  const isPageHidden = useIsPageHidden();
  const [announced, setAnnounced] = useState<Toast | null>(null);
  const tornAtRef = useRef<DOMRect | null>(null);
  useEffect(() => {
    restoreSavedToast();
    window.addEventListener('pagehide', saveToastForNextPage);
    return () => window.removeEventListener('pagehide', saveToastForNextPage);
  }, []);
  return (
    <>
      <ToastAnnouncer toast={announced} />
      {/* Taken off while nobody looks, so its time begins when somebody does */}
      {toasts.length > 0 && !isPageHidden && (
        <section className="toasts" aria-label="Message">
          {topToast ? (
            <ToastCard
              key={topToast.id}
              toast={topToast}
              hasMore={toasts.length > 1}
              onShown={() => setAnnounced(topToast)}
              tornAtRef={tornAtRef}
            />
          ) : (
            <CollapsedToasts toasts={toasts} tornAtRef={tornAtRef} />
          )}
        </section>
      )}
    </>
  );
};

/** Both places are always there, or the first message is not read out. */
const ToastAnnouncer = ({ toast }: { toast: Toast | null }) => {
  const hasFailed = toast?.tone === TOAST_TONE.FAILED;
  // The key makes it a new message when the words are the same
  const message = toast && (
    <span key={`${toast.id}-${toast.revision}`}>{toast.screenReaderText ?? toast.text}</span>
  );
  return (
    <>
      <output className="sr-only">{!hasFailed && message}</output>
      <div role="alert" className="sr-only">
        {hasFailed && message}
      </div>
    </>
  );
};

const CollapsedToasts = ({
  toasts,
  tornAtRef,
}: {
  toasts: readonly Toast[];
  tornAtRef: RefObject<DOMRect | null>;
}) => {
  const stubRef = useRef<HTMLButtonElement>(null);
  const [{ text, icon = MOOD.OOPS }] = toasts as [Toast];
  useLayoutEffect(() => {
    const from = tornAtRef.current;
    tornAtRef.current = null;
    if (!from || !stubRef.current || prefersReducedMotion()) {
      return;
    }
    const to = stubRef.current.getBoundingClientRect();
    const x = from.x - to.x;
    const y = from.y + from.height / 2 - to.y - to.height / 2;
    stubRef.current.animate(
      { transform: [`translate(${x}px, ${y}px)`, 'none'] },
      { duration: MOVE_TO_EDGE_MS, easing: EASE_IN_OUT },
    );
  }, [tornAtRef]);
  return (
    <button
      ref={stubRef}
      type="button"
      className="toast-left"
      aria-label={
        toasts.length === 1 ? `${text}. Show` : `${toasts.length} things did not work. Show`
      }
      onClick={({ detail, currentTarget }) => {
        const container = currentTarget.parentElement;
        restoreToasts();
        // Pressed with the keyboard, which goes on in the toast and holds its time. After a mouse the time must run
        if (detail === 0) {
          requestAnimationFrame(() =>
            container?.querySelector<HTMLElement>('.toast-ways > *')?.focus(),
          );
        }
      }}
    >
      <MarkIcon mark={icon} />
      {toasts.length > 1 && <span className="figures">{toasts.length}</span>}
    </button>
  );
};
