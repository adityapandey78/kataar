'use client';
import Link from 'next/link';
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Back } from '@/common/components/icons';
import type { Says } from '@/common/helpers/operation';
import { useAction } from '@/common/hooks/use-action';

// Above what stands beside it: letters as large as a title or a count reach out of their lines, and would take the press
const LOOK =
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
    // The spinner stands in the place of the icon
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${LOOK} aria-busy:[&>svg]:hidden ${className}`}
    >
      {busy && <span className="spinner" aria-hidden />}
      {children}
    </button>
  );
};

/** A link that looks like, and stands next to, a `TextButton`. */
export const ActionLink = ({ className = '', ...rest }: ComponentProps<typeof Link>) => {
  return <Link {...rest} className={`${LOOK} ${className}`} />;
};

/** To the page this one belongs to. */
export const BackLink = ({ children, ...rest }: ComponentProps<typeof ActionLink>) => (
  <ActionLink {...rest}>
    <Back className="size-4" />
    {children}
  </ActionLink>
);

interface ConfirmProps<Answer> {
  /** What it does, in a word or two. */
  children: string;
  /** Stands before the words. */
  icon?: ReactNode;
  /** The same with its object, for those who hear the button without seeing its row. */
  label?: string;
  title: string;
  body: ReactNode;
  /** The button that does it. Left out: the same words as here. */
  confirmLabel?: string;
  /** The way out. */
  keep?: string;
  /** Something is lost by it. */
  danger?: boolean;
  /** For the one main action of a page. */
  raised?: boolean;
  disabled?: boolean;
  /** For what the question says and what may have changed since the page was loaded. */
  onAsk?(): unknown;
  /** The question stays, busy, until this is done, and shows why when it fails. */
  onConfirm(): Promise<Answer>;
  /** Goes to the next page after that. The question stays, busy, until that page is there. */
  leave?(): void;
  /** How it went, for whoever is told by a toast. */
  says?: Says<Answer>;
  explain?: (error: unknown) => string;
}

/** Nothing has the keyboard, because what had it was taken away or switched off. */
export const focusLost = () => document.activeElement === document.body;

/** Asks once more before something that cannot be taken back. */
export const ConfirmButton = <Answer,>({
  children,
  icon,
  label,
  title,
  body,
  confirmLabel = children,
  keep = 'Keep',
  danger,
  raised = false,
  disabled,
  onAsk,
  onConfirm,
  leave,
  says,
  explain,
}: ConfirmProps<Answer>) => {
  const [asking, setAsking] = useState(false);
  const { busy, error, run, clearError } = useAction(explain);
  const confirmed = useRef(false);
  // Done: the button went away with what it was for, so the keyboard starts again at the top of the page
  useEffect(
    () => () => {
      if (confirmed.current && focusLost()) {
        document.getElementById('main')?.focus({ preventScroll: true });
      }
    },
    [],
  );
  const confirm = async () => {
    confirmed.current = true;
    const done = await run(onConfirm, says, { leave });
    confirmed.current = done;
    if (done && !leave) {
      setAsking(false);
    }
  };
  const Main = raised ? Button : TextButton;
  return (
    <>
      <Main
        aria-label={label}
        disabled={disabled}
        onClick={() => {
          clearError();
          setAsking(true);
          onAsk?.();
        }}
      >
        {icon}
        {children}
      </Main>
      <ConfirmDialog
        open={asking}
        title={title}
        body={body}
        confirmLabel={confirmLabel}
        cancelLabel={keep}
        danger={danger}
        busy={busy}
        error={error}
        onConfirm={() => void confirm()}
        onCancel={() => setAsking(false)}
      />
    </>
  );
};
