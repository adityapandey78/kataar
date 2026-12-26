'use client';
import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { Loader } from '@/common/components/loader';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { LOADER_BOX, NOTICE_TONE } from '@/common/constants/looks';
import { focusMain } from '@/common/helpers/focus';
import { capitalize } from '@/common/helpers/format';
import { startWait, endWait, NO_WAIT, waitSoFar } from '@/common/helpers/wait-clock';
import { useAction } from '@/common/hooks/use-action';
import { useHasElapsed } from '@/common/hooks/use-has-elapsed';
import type { LoadingProps } from '@/common/types/components';

/** A fast answer shows nothing at all. globals.css has the same number. */
const SHOW_AFTER_MS = 400;
const SHOW_TEXT_AFTER_MS = 2_000;
const SLOW_AFTER_MS = 8_000;

export const Loading = ({ what, isMain = false, children, box }: LoadingProps) => {
  const [{ waitedMs, withLoader }] = useState(box ? NO_WAIT : waitSoFar);
  // Bars after the loader would be a second wait
  const staysWithLoader = isMain && withLoader && waitedMs > SHOW_AFTER_MS;
  if (children === undefined || staysWithLoader) {
    return <CentredLoader what={what} box={box} waitedMs={waitedMs} isContinued={withLoader} />;
  }
  return (
    <BlankLayout what={what} isMain={isMain} waitedMs={waitedMs}>
      {children}
    </BlankLayout>
  );
};

const CentredLoader = ({
  what,
  box,
  waitedMs,
  isContinued,
}: {
  what: string;
  box: LoadingProps['box'];
  waitedMs: number;
  isContinued: boolean;
}) => {
  const isEntryCode = box === LOADER_BOX.CODE;
  const isShown = useHasElapsed(SHOW_AFTER_MS - waitedMs);
  const isTextDue = useHasElapsed(SHOW_TEXT_AFTER_MS - waitedMs);
  const isSlow = useHasElapsed(SLOW_AFTER_MS - waitedMs);
  useEffect(() => {
    if (box) {
      return;
    }
    startWait(waitedMs, true);
    return endWait;
  }, [box, waitedMs]);
  return (
    <div
      aria-busy
      className={box ? 'loader-box' : 'loader-page'}
      data-goes-on={isContinued || undefined}
      style={waitedStyle(waitedMs)}
    >
      <div className="loader-place">
        <Loader onEntryCode={isEntryCode} />
        {/* Read out as soon as the drawing is there, and seen a little later */}
        <output className="loader-words" data-unsaid={!(isTextDue || isEntryCode) || undefined}>
          {isShown && (isSlow ? stillGettingText(what) : `Getting ${what}`)}
        </output>
      </div>
    </div>
  );
};

const BlankLayout = ({
  what,
  isMain,
  waitedMs,
  children,
}: {
  what: string;
  isMain: boolean;
  waitedMs: number;
  children: ReactNode;
}) => {
  const isSlow = useHasElapsed(SLOW_AFTER_MS, isMain);
  return (
    <div aria-busy>
      <div inert aria-hidden className="blank" style={waitedStyle(waitedMs)}>
        {children}
      </div>
      <output className="block text-mute">
        <span className="sr-only">Loading {what}</span>
        {isSlow && <span className="mt-5 block">{stillGettingText(what)}</span>}
      </output>
    </div>
  );
};

const waitedStyle = (waitedMs: number) =>
  ({ '--waited': `${Math.round(waitedMs)}ms` }) as CSSProperties;

const stillGettingText = (what: string) =>
  `Still getting ${what}. This is taking longer than it should.`;

/** A question that hangs becomes an error by itself (`fetchInTime`). */
export const LoadingOrError = ({
  error,
  onRetry,
  ...loading
}: LoadingProps & { error: string | null; onRetry(): unknown }) => {
  if (!error) {
    return <Loading {...loading} />;
  }
  const { what } = loading;
  return <LoadError onRetry={onRetry}>{`${capitalize(what)} did not load. ${error}`}</LoadError>;
};

/** For a button that can go away while the keyboard is on it. */
const passFocusOn = (button: HTMLButtonElement) => () => {
  if (document.activeElement === button) {
    focusMain();
  }
};

export const LoadError = ({ children, onRetry }: { children: string; onRetry(): unknown }) => {
  const { busy, run } = useAction();
  const retry = () => {
    if (!busy) {
      void run(async () => onRetry());
    }
  };
  const handleOnline = useEffectEvent(retry);
  useEffect(() => {
    const retryOnline = () => handleOnline();
    window.addEventListener('online', retryOnline);
    return () => window.removeEventListener('online', retryOnline);
  }, []);
  return (
    <Notice
      tone={NOTICE_TONE.FAILED}
      action={
        // Not switched off while it tries: that would take the keyboard away from it
        <TextButton
          ref={passFocusOn}
          aria-disabled={busy}
          className="gap-2 text-ink"
          onClick={retry}
        >
          {busy && <span aria-hidden className="spinner" />}
          {busy ? 'Trying again' : 'Try again'}
        </TextButton>
      }
    >
      {children}
    </Notice>
  );
};
