'use client';
import Link from 'next/link';
import type { CSSProperties, RefObject } from 'react';
import { Cross } from '@/common/components/icons';
import { MarkIcon } from '@/common/components/moods';
import { MOOD } from '@/common/constants/moods';
import { TOAST_TONE } from '@/common/constants/progress';
import { dismissToast, toastDurationSeconds } from '@/common/helpers/toast';
import { useClearPrivateQueries } from '@/common/hooks/use-api-query';
import { useSwipeAway } from '@/common/hooks/use-swipe-away';
import { useToastExit } from '@/common/hooks/use-toast-exit';
import type { Toast } from '@/common/types/helpers';
import '@/common/components/messages.css';

export const ToastCard = ({
  toast,
  hasMore,
  onShown,
  tornAtRef,
}: {
  toast: Toast;
  hasMore: boolean;
  onShown(): void;
  tornAtRef: RefObject<DOMRect | null>;
}) => {
  const { revision, tone, text } = toast;
  const { cardRef, stubRef, bodyRef, rememberFocus, returnFocus, slideOut, tearOff } = useToastExit(
    toast,
    tornAtRef,
  );
  const swipeHandlers = useSwipeAway((transform) => void slideOut(transform));
  return (
    <div
      ref={cardRef}
      className="toast"
      data-tone={tone}
      data-more={hasMore || undefined}
      {...swipeHandlers}
      onFocus={rememberFocus}
    >
      <span key={revision} ref={stubRef} aria-hidden className="toast-stub">
        <ToastMark toast={toast} />
      </span>
      <div ref={bodyRef} className="toast-rest">
        <p className="toast-words">
          <span>{text}</span>
        </p>
        <span className="toast-ways">
          <ToastAction toast={toast} onPress={returnFocus} />
          <button
            type="button"
            aria-label="Close this message"
            className="toast-close"
            onClick={() => void slideOut()}
          >
            <Cross className="size-4" />
          </button>
        </span>
        {/* This animation is the clock. It begins when the toast can be seen, and stands still when the style sheet says so */}
        <span
          key={`clock-${revision}`}
          aria-hidden
          className="toast-clock"
          style={{ '--lasts': `${toastDurationSeconds(toast)}s` } as CSSProperties}
          onAnimationStart={onShown}
          onAnimationEnd={() => void (tone === TOAST_TONE.FAILED ? tearOff() : slideOut())}
        />
      </div>
    </div>
  );
};

const ToastAction = ({ toast, onPress }: { toast: Toast; onPress(): void }) => {
  const clearPrivateQueries = useClearPrivateQueries();
  if (!toast.action) {
    return null;
  }
  const { label, target } = toast.action;
  if (typeof target === 'string') {
    return (
      <Link href={target} onClick={() => dismissToast(toast)}>
        {label}
      </Link>
    );
  }
  const runAction = () => {
    onPress();
    // Undo is a change too
    void Promise.resolve(target(toast)).finally(clearPrivateQueries);
  };
  return (
    <button type="button" onClick={runAction}>
      {label}
    </button>
  );
};

const ToastMark = ({ toast: { tone, icon } }: { toast: Toast }) => {
  switch (tone) {
    case TOAST_TONE.DONE:
      return <MarkIcon mark={icon ?? MOOD.NOD} />;
    case TOAST_TONE.FAILED:
      return <MarkIcon mark={icon ?? MOOD.OOPS} />;
    case TOAST_TONE.BUSY:
      return <span className="spinner" />;
  }
};
