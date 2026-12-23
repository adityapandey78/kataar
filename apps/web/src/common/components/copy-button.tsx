'use client';
import { useEffect, useState } from 'react';
import { TextButton } from '@/common/components/text-button';

const SAID_MS = 2_000;

/** Copies `value` and says so for a moment. `label` names it for those who do not see what it stands next to. */
export function CopyButton({ value, label, children = 'Copy' }: { value: string; label?: string; children?: string }) {
  const [outcome, setOutcome] = useState<string | null>(null);
  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(() => setOutcome(null), SAID_MS);
    return () => clearTimeout(timer);
  }, [outcome]);
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => setOutcome('Copied'),
      () => setOutcome('Not copied'),
    );
  return (
    <TextButton aria-label={outcome ?? label} onClick={() => void copy()}>
      {/* Both words share one cell, so nothing beside the button moves */}
      <span className="grid">
        <span className={`col-start-1 row-start-1 ${outcome ? 'invisible' : ''}`}>{children}</span>
        <span className={`col-start-1 row-start-1 ${outcome ? '' : 'invisible'}`}>{outcome ?? 'Copied'}</span>
      </span>
      <output className="sr-only">{outcome}</output>
    </TextButton>
  );
}
