'use client';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from '@/common/components/button';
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
  /** Also Escape and a press beside it. Not called while busy. */
  onCancel(): void;
}

/** Asks before something that cannot be taken back. The browser keeps the keyboard inside, and gives it back afterwards. */
export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, danger = false, busy = false, error, onConfirm, onCancel }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return dialog.current?.close();
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    cancelButton.current?.focus();
  }, [open]);
  const cancel = () => {
    if (!busy) onCancel();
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
        cancel();
      }}
      // A browser may close it after a second Escape without asking
      onClose={() => open && cancel()}
    >
      <div className="ask-panel">
        <h2 id={`${id}-title`} className="display text-[2.25rem] !leading-none break-words lg:text-[2.75rem]">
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
          <Button ref={cancelButton} tone="quiet" disabled={busy} onClick={cancel}>
            {cancelLabel}
          </Button>
          <Button tone={danger ? 'danger' : 'plain'} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
