'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/common/components/button';
import { BUTTON_TONE } from '@/common/constants/looks';
import { checkCancelledError } from '@/common/helpers/bot-check';
import { solveTurnstile } from '@/common/services/turnstile';
import type { BotCheckProps } from '@/common/types/components';
import '@/common/components/controls.css';

export const BotCheck = ({ needed, onSolved, onUnsolved }: BotCheckProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isAsking, setIsAsking] = useState(false);
  useEffect(() => {
    if (isAsking) {
      dialogRef.current?.showModal();
    }
  }, [isAsking]);
  useEffect(() => {
    const abortController = new AbortController();
    solveTurnstile(
      needed,
      containerRef.current!,
      () => setIsAsking(true),
      abortController.signal,
    ).then(
      (token) => abortController.signal.aborted || onSolved(token),
      (error: Error) => abortController.signal.aborted || onUnsolved(error),
    );
    return () => abortController.abort();
  }, [needed, onSolved, onUnsolved]);
  const cancel = () => onUnsolved(checkCancelledError());
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="check-title"
      aria-describedby="check-body"
      inert={!isAsking}
      className="ask not-open:pointer-events-none not-open:fixed not-open:inset-0 not-open:block not-open:opacity-0"
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      // A browser may close it after a second Escape without asking
      onClose={cancel}
    >
      <div className="ask-panel">
        <h2 id="check-title" className="display text-[2.25rem] !leading-none lg:text-[2.75rem]">
          One quick check
        </h2>
        <p id="check-body" className="mt-4 mb-6 leading-snug text-mute">
          Show that you are not a robot, and we go on at once.
        </p>
        <div ref={containerRef} className="min-h-[65px] max-[22rem]:-mx-3" />
        <div className="ask-answers">
          <Button tone={BUTTON_TONE.QUIET} onClick={cancel}>
            Not now
          </Button>
        </div>
      </div>
    </dialog>
  );
};
