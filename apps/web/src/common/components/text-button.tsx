'use client';
import Link from 'next/link';
import { type ComponentProps, useEffect, useRef, useState } from 'react';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Back } from '@/common/components/icons';
import { focusMain, isFocusLost } from '@/common/helpers/focus';
import { useAction } from '@/common/hooks/use-action';
import type { ConfirmProps } from '@/common/types/components';

// Above what stands beside it: letters as large as a title or a count reach out of their lines, and would take the press
const LINK_CLASSES =
  'relative z-1 inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-3 not-aria-busy:disabled:text-faint not-aria-busy:disabled:no-underline';

/** For everything that is not the page's one main action. */
export const TextButton = ({
  busy = false,
  disabled,
  className = '',
  children,
  ...rest
}: ComponentProps<'button'> & { busy?: boolean }) => {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${LINK_CLASSES} aria-busy:[&>svg]:hidden ${className}`}
    >
      {busy && <span className="spinner" aria-hidden />}
      {children}
    </button>
  );
};

export const ActionLink = ({ className = '', ...rest }: ComponentProps<typeof Link>) => {
  return <Link {...rest} className={`${LINK_CLASSES} ${className}`} />;
};

export const BackLink = ({ children, ...rest }: ComponentProps<typeof ActionLink>) => (
  <ActionLink {...rest}>
    <Back className="size-4" />
    {children}
  </ActionLink>
);

export const ConfirmButton = <Answer,>({
  children,
  icon,
  label,
  title,
  body,
  confirmLabel = children,
  cancelLabel = 'Keep',
  danger,
  raised = false,
  disabled,
  onAsk,
  ...action
}: ConfirmProps<Answer>) => {
  const { isAsking, busy, error, ask, confirm, cancel } = useConfirmation(action);
  const AskButton = raised ? Button : TextButton;
  return (
    <>
      <AskButton
        aria-label={label}
        disabled={disabled}
        onClick={() => {
          ask();
          onAsk?.();
        }}
      >
        {icon}
        {children}
      </AskButton>
      <ConfirmDialog
        open={isAsking}
        title={title}
        body={body}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        danger={danger}
        busy={busy}
        error={error}
        onConfirm={() => void confirm()}
        onCancel={cancel}
      />
    </>
  );
};

const useConfirmation = <Answer,>({
  onConfirm,
  navigate,
  messages,
  explain,
}: Pick<ConfirmProps<Answer>, 'onConfirm' | 'navigate' | 'messages' | 'explain'>) => {
  const [isAsking, setIsAsking] = useState(false);
  const { busy, error, run, clearError } = useAction(explain);
  const isConfirmedRef = useRef(false);
  // Done: the button went away with what it was for
  useEffect(
    () => () => {
      if (isConfirmedRef.current && isFocusLost()) {
        focusMain();
      }
    },
    [],
  );

  const ask = () => {
    clearError();
    setIsAsking(true);
  };
  const confirm = async () => {
    // Also while it runs, because the button can go away before the answer is handled
    isConfirmedRef.current = true;
    const isDone = await run(onConfirm, messages, { navigate });
    isConfirmedRef.current = isDone;
    if (isDone && !navigate) {
      setIsAsking(false);
    }
  };
  return { isAsking, busy, error, ask, confirm, cancel: () => setIsAsking(false) };
};
