'use client';
import { useEffect, useRef, useState } from 'react';
import type { CheckNeeded } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { BUTTON_TONE } from '@/common/constants/looks';
import { checkLeft } from '@/common/helpers/check';
import { solveTurnstile } from '@/common/services/turnstile';
import '@/common/components/controls.css';

export interface CheckProps {
  needed: CheckNeeded;
  onSolved(token: string): void;
  onUnsolved(why: Error): void;
}

/** The check for bots. It works unseen, and turns into a dialog only when it wants something of this person: over the seats, too. */
export const Check = ({ needed, onSolved, onUnsolved }: CheckProps) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [asks, setAsks] = useState(false);
  useEffect(() => {
    if (asks) {
      dialog.current?.showModal();
    }
  }, [asks]);
  useEffect(() => {
    const leaving = new AbortController();
    solveTurnstile(needed, container.current!, () => setAsks(true), leaving.signal).then(
      (token) => leaving.signal.aborted || onSolved(token),
      (why: Error) => leaving.signal.aborted || onUnsolved(why),
    );
    return () => leaving.abort();
  }, [needed, onSolved, onUnsolved]);
  const leave = () => onUnsolved(checkLeft());
  return (
    <dialog
      ref={dialog}
      aria-labelledby="check-title"
      aria-describedby="check-body"
      inert={!asks}
      className="ask not-open:pointer-events-none not-open:fixed not-open:inset-0 not-open:block not-open:opacity-0"
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      // A browser may close it after a second Escape without asking
      onClose={leave}
    >
      <div className="ask-panel">
        <h2 id="check-title" className="display text-[2.25rem] !leading-none lg:text-[2.75rem]">
          One quick check
        </h2>
        <p id="check-body" className="mt-4 mb-6 leading-snug text-mute">
          Show that you are not a robot, and we go on at once.
        </p>
        <div ref={container} className="min-h-[65px] max-[22rem]:-mx-3" />
        <div className="ask-answers">
          <Button tone={BUTTON_TONE.QUIET} onClick={leave}>
            Not now
          </Button>
        </div>
      </div>
    </dialog>
  );
};
