'use client';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from '@/common/components/button';
import { BUTTON_TONE } from '@/common/constants/looks';
import '@/common/components/controls.css';

interface Props {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** Something is lost: the button that does it is amber. */
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm(): void;
  /** Also Escape and a press beside it, unless there is `onLeave`. Not called while busy. */
  onCancel(): void;
  /** For a question with two answers that both do something: the way out of it, which does nothing. */
  onLeave?(): void;
}

/** Asks before something that cannot be taken back. The browser keeps the keyboard inside, and gives it back afterwards. */
export const ConfirmDialog = ({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  error,
  onConfirm,
  onCancel,
  onLeave,
}: Props) => {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) {
      return dialog.current?.close();
    }
    if (dialog.current?.open) {
      return;
    }
    dialog.current?.showModal();
    cancelButton.current?.focus();
  }, [open]);
  const cancel = () => {
    if (!busy) {
      onCancel();
    }
  };
  const leave = () => {
    if (!busy) {
      (onLeave ?? onCancel)();
    }
  };
  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      className="ask"
      closedby="any"
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      // A browser may close it after a second Escape without asking
      onClose={() => open && leave()}
    >
      <div className="ask-panel">
        <h2
          id={`${id}-title`}
          className="display text-[2.25rem] !leading-none break-words lg:text-[2.75rem]"
        >
          {title}
        </h2>
        <div id={`${id}-body`} className="mt-4 text-[1.0625rem] leading-snug text-mute">
          {body}
        </div>
        {error && (
          <p role="alert" className="mt-4 border-l-4 border-alert py-1 pl-4 font-medium text-alert">
            {error}
          </p>
        )}
        <div className="ask-answers">
          <Button ref={cancelButton} tone={BUTTON_TONE.QUIET} disabled={busy} onClick={cancel}>
            {cancelLabel}
          </Button>
          <Button
            tone={danger ? BUTTON_TONE.DANGER : BUTTON_TONE.PLAIN}
            busy={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
        {onLeave && (
          <button
            type="button"
            className="mt-4 min-h-11 font-bold underline underline-offset-3"
            onClick={leave}
          >
            Cancel
          </button>
        )}
      </div>
    </dialog>
  );
};
