'use client';
import { type CSSProperties, useEffect, useId, useRef, useState } from 'react';
import { Alert, Copy, Tick } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import '@/common/components/messages.css';

const SAID_MS = 2_000;

type Outcome = 'Copied' | 'Not copied';

/**
 * Copies `value` and says so for a moment. When the browser does not allow it, the value opens under the button, selected, to be copied by hand.
 * `label` names it for those who do not see what it stands next to, and begins with the words on the button.
 */
export function CopyButton({ value, label, children = 'Copy' }: { value: string; label?: string; children?: string }) {
  const anchor = `--copy-${useId()}`;
  const byHand = useRef<HTMLSpanElement>(null);
  // Each press counts, so a second one stamps again and has its full time
  const [{ outcome, turn }, setSaid] = useState<{ outcome: Outcome | null; turn: number }>({ outcome: null, turn: 0 });
  const say = (next: Outcome | null) => setSaid((before) => ({ outcome: next, turn: before.turn + 1 }));

  useEffect(() => {
    if (outcome !== 'Copied') return;
    const timer = setTimeout(() => setSaid({ outcome: null, turn }), SAID_MS);
    return () => clearTimeout(timer);
  }, [outcome, turn]);

  const copy = async () => {
    try {
      // On an address without https there is no clipboard at all, which ends up below as well
      await navigator.clipboard.writeText(value);
      say('Copied');
    } catch {
      say('Not copied');
      byHand.current?.showPopover();
    }
  };
  const copiedByHand = () => {
    say('Copied');
    byHand.current?.hidePopover();
  };

  return (
    <>
      <TextButton aria-label={label} className={outcome === 'Not copied' ? 'text-alert' : ''} style={{ anchorName: anchor } as CSSProperties} onClick={() => void copy()}>
        <Sign key={turn} outcome={outcome} />
        {/* All words share one cell, so nothing beside the button moves */}
        <span className="grid text-left">
          {[children, 'Copied', 'Not copied'].map((words) => (
            <span key={words} className={`col-start-1 row-start-1 ${words === (outcome ?? children) ? '' : 'invisible'}`}>
              {words}
            </span>
          ))}
        </span>
      </TextButton>
      {/* The browser closes it on Escape and on a press beside it, and gives the keyboard back to the button */}
      <span
        ref={byHand}
        popover="auto"
        className="note copy-note"
        style={{ positionAnchor: anchor } as CSSProperties}
        onToggle={(event) => {
          if (event.newState === 'open') event.currentTarget.querySelector('input')?.select();
          else setSaid((now) => (now.outcome === 'Not copied' ? { ...now, outcome: null } : now));
        }}
      >
        <label>
          Copy it from here
          {/* Not at once: the browser takes what is selected after this event */}
          <input readOnly value={value} onCopy={() => setTimeout(copiedByHand)} />
        </label>
      </span>
      <output className="sr-only">{outcome && <span key={turn}>{outcome === 'Copied' ? 'Copied' : 'Not copied. It is selected, so you can copy it from here.'}</span>}</output>
    </>
  );
}

function Sign({ outcome }: { outcome: Outcome | null }) {
  switch (outcome) {
    case 'Copied':
      return <Tick className="size-5 animate-[stamp_260ms_var(--ease-out)] motion-reduce:animate-none" />;
    case 'Not copied':
      return <Alert />;
    case null:
      return <Copy />;
  }
}
