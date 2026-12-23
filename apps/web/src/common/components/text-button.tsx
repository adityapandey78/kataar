'use client';
import Link from 'next/link';
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Back } from '@/common/components/icons';
import type { Says } from '@/common/helpers/operation';
import { useAction } from '@/common/hooks/use-action';

const LOOK = 'inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-3 disabled:text-faint disabled:no-underline';

/** For everything that is not the page's one main action. */
export function TextButton({ className = '', ...rest }: ComponentProps<'button'>) {
  return <button type="button" {...rest} className={`${LOOK} ${className}`} />;
}

/** A link that looks like, and stands next to, a `TextButton`. */
export function ActionLink({ className = '', ...rest }: ComponentProps<typeof Link>) {
  return <Link {...rest} className={`${LOOK} ${className}`} />;
}

/** To the page this one belongs to. */
export const BackLink = ({ children, ...rest }: ComponentProps<typeof ActionLink>) => (
  <ActionLink {...rest}>
    <Back className="size-4" />
    {children}
  </ActionLink>
);

interface ConfirmProps {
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
  /** The question stays, busy, until this is done, and shows why when it fails. */
  onConfirm(): Promise<unknown>;
  /** How it went, for whoever is told by a toast. */
  says?: Says;
  explain?: (error: unknown) => string;
}

/** Nothing has the keyboard, because what had it was taken away or switched off. */
const focusLost = () => document.activeElement === document.body;

/** Asks once more before something that cannot be taken back. */
export function ConfirmButton({ children, icon, label, title, body, confirmLabel = children, keep = 'Keep', danger, raised = false, disabled, onConfirm, says, explain }: ConfirmProps) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run, clearError } = useAction(explain);
  const confirmed = useRef(false);
  // Done: the button went away with what it was for, so the keyboard starts again at the top of the page
  useEffect(
    () => () => {
      if (confirmed.current && focusLost()) document.getElementById('main')?.focus({ preventScroll: true });
    },
    [],
  );
  const confirm = async () => {
    confirmed.current = true;
    const done = await run(onConfirm, says);
    confirmed.current = done;
    if (done) setAsking(false);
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
        }}
      >
        {icon}
        {children}
      </Main>
      <ConfirmDialog open={asking} title={title} body={body} confirmLabel={confirmLabel} cancelLabel={keep} danger={danger} busy={busy} error={error} onConfirm={() => void confirm()} onCancel={() => setAsking(false)} />
    </>
  );
}
