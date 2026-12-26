'use client';
import { useEffect, useRef, useState } from 'react';
import { CopyByHand } from '@/common/components/controls';
import { Alert, Copy, Tick } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { COPY_RESULT, type CopyResult } from '@/common/constants/progress';
import { logFailure } from '@/common/helpers/log-failure';
import '@/common/components/messages.css';

const SHOW_COPIED_MS = 2_000;

/** Each press counts, so a second one stamps again and has its full time. */
const useCopyResult = () => {
  const [{ result, pressCount }, setState] = useState<{
    result: CopyResult | null;
    pressCount: number;
  }>({ result: null, pressCount: 0 });

  useEffect(() => {
    if (result !== COPY_RESULT.COPIED) {
      return;
    }
    const timer = setTimeout(() => setState({ result: null, pressCount }), SHOW_COPIED_MS);
    return () => clearTimeout(timer);
  }, [result, pressCount]);

  const setResult = (next: CopyResult | null) =>
    setState((before) => ({ result: next, pressCount: before.pressCount + 1 }));
  return { result, pressCount, setResult };
};

/** A function is asked at the press: what the server drew does not know our address yet. When the browser does not allow it, the value opens under the button, selected, to be copied by hand. `label` names it for those who do not see what it stands next to, and begins with the words on the button. */
export const CopyButton = ({
  value,
  label,
  children = 'Copy',
}: {
  value: string | (() => string);
  label?: string;
  children?: string;
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { result, pressCount, setResult } = useCopyResult();
  const getValue = () => (typeof value === 'string' ? value : value());

  const copy = async () => {
    try {
      // On an address without https there is no clipboard at all, which ends up below as well
      await navigator.clipboard.writeText(getValue());
      setResult(COPY_RESULT.COPIED);
    } catch (failure) {
      logFailure(failure);
      setResult(COPY_RESULT.NOT_COPIED);
    }
  };

  return (
    <>
      <TextButton
        ref={buttonRef}
        aria-label={label}
        className={result === COPY_RESULT.NOT_COPIED ? 'text-alert' : ''}
        onClick={() => void copy()}
      >
        <ResultIcon key={pressCount} result={result} />
        <ButtonText idleText={children} shownText={result ?? children} />
      </TextButton>
      {result === COPY_RESULT.NOT_COPIED && (
        <CopyByHand
          value={getValue()}
          buttonRef={buttonRef}
          onCopied={() => setResult(COPY_RESULT.COPIED)}
          onClose={() => setResult(null)}
        />
      )}
      <output className="sr-only">
        {result && (
          <span key={pressCount}>
            {result === COPY_RESULT.COPIED
              ? 'Copied'
              : 'Not copied. It is selected, so you can copy it from here.'}
          </span>
        )}
      </output>
    </>
  );
};

/** All texts share one cell, so nothing beside the button moves. */
const ButtonText = ({ idleText, shownText }: { idleText: string; shownText: string }) => (
  <span className="grid text-left">
    {[idleText, COPY_RESULT.COPIED, COPY_RESULT.NOT_COPIED].map((text) => (
      <span
        key={text}
        className={`col-start-1 row-start-1 ${text === shownText ? '' : 'invisible'}`}
      >
        {text}
      </span>
    ))}
  </span>
);

const ResultIcon = ({ result }: { result: CopyResult | null }) => {
  switch (result) {
    case COPY_RESULT.COPIED:
      return (
        <Tick className="size-5 animate-[stamp_260ms_var(--ease-out)] motion-reduce:animate-none" />
      );
    case COPY_RESULT.NOT_COPIED:
      return <Alert />;
    case null:
      return <Copy />;
  }
};
