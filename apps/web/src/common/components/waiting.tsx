'use client';
import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { Loader } from '@/common/components/loader';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { LOADER_BOX, type LoaderBox, NOTICE_TONE } from '@/common/constants/looks';
import { beginWait, endWait, NONE, waitSoFar } from '@/common/helpers/wait-clock';
import { useAction } from '@/common/hooks/use-action';
import { useAfter } from '@/common/hooks/use-after';

/** A fast answer shows nothing at all. globals.css has the same number. */
const SHOWN_MS = 400;
const WORDS_MS = 2_000;
const SLOW_MS = 8_000;

interface LoadingProps {
  /** What is on its way, as it is read out: "your orders". */
  what: string;
  /** The page's most important part. Only this one speaks when it takes long. */
  lead?: boolean;
  /** Where the layout is known: the same layout in quiet bars, each in the exact place of what will stand there. Without it the loader stands in the middle of the page. */
  children?: ReactNode;
  /** The loader for one box that waits, in the middle of it. The box is `relative`. `code` is the white square of an entry code. */
  box?: LoaderBox;
}

/** The place of something that has not arrived yet. */
export const Loading = ({ what, lead = false, children, box }: LoadingProps) => {
  const [{ waited, withLoader }] = useState(box ? NONE : waitSoFar);
  // Bars after the loader would be a second wait
  if (children === undefined || (lead && withLoader && waited > SHOWN_MS)) {
    return <InTheMiddle what={what} box={box} waited={waited} goesOn={withLoader} />;
  }
  return (
    <Bars what={what} lead={lead} waited={waited}>
      {children}
    </Bars>
  );
};

const InTheMiddle = ({
  what,
  box,
  waited,
  goesOn,
}: {
  what: string;
  box: LoadingProps['box'];
  waited: number;
  goesOn: boolean;
}) => {
  const shown = useAfter(SHOWN_MS - waited);
  const talks = useAfter(WORDS_MS - waited) || box === LOADER_BOX.CODE;
  const slow = useAfter(SLOW_MS - waited);
  useEffect(() => {
    if (box) {
      return;
    }
    beginWait(waited, true);
    return endWait;
  }, [box, waited]);
  return (
    <div
      aria-busy
      className={box ? 'loader-box' : 'loader-page'}
      data-goes-on={goesOn || undefined}
      style={since(waited)}
    >
      <div className="loader-place">
        <Loader code={box === LOADER_BOX.CODE} />
        {/* Read out as soon as the drawing is there, and seen a little later */}
        <output className="loader-words" data-unsaid={!talks || undefined}>
          {shown && (slow ? stillGetting(what) : `Getting ${what}`)}
        </output>
      </div>
    </div>
  );
};

const Bars = ({
  what,
  lead,
  waited,
  children,
}: {
  what: string;
  lead: boolean;
  waited: number;
  children: ReactNode;
}) => {
  const slow = useAfter(SLOW_MS, lead);
  return (
    <div aria-busy>
      <div inert aria-hidden className="blank" style={since(waited)}>
        {children}
      </div>
      <output className="block text-mute">
        <span className="sr-only">Loading {what}</span>
        {slow && <span className="mt-5 block">{stillGetting(what)}</span>}
      </output>
    </div>
  );
};

const since = (waited: number) => ({ '--waited': `${Math.round(waited)}ms` }) as CSSProperties;

const stillGetting = (what: string) =>
  `Still getting ${what}. This is taking longer than it should.`;

/** Part of a page that has not arrived yet, or did not. The rest of the page goes on without it. A question that hangs becomes an error by itself (`fetchInTime`). */
export const Waiting = ({
  error,
  onRetry,
  ...loading
}: LoadingProps & { error: string | null; onRetry(): unknown }) => {
  if (!error) {
    return <Loading {...loading} />;
  }
  const { what } = loading;
  return (
    <LoadError
      onRetry={onRetry}
    >{`${what.charAt(0).toUpperCase()}${what.slice(1)} did not load. ${error}`}</LoadError>
  );
};

/** The keyboard goes on from the top of the page when the button it was on goes away. */
const passFocusOn = (button: HTMLButtonElement) => () => {
  if (document.activeElement === button) {
    document.getElementById('main')?.focus({ preventScroll: true });
  }
};

/** Tries again when it is pressed, and by itself once the connection is back. */
export const LoadError = ({ children, onRetry }: { children: string; onRetry(): unknown }) => {
  const { busy, run } = useAction();
  const retry = () => {
    if (!busy) {
      void run(async () => onRetry());
    }
  };
  const backOnline = useEffectEvent(retry);
  useEffect(() => {
    const listen = () => backOnline();
    window.addEventListener('online', listen);
    return () => window.removeEventListener('online', listen);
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
