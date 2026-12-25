import type { ReactNode } from 'react';

/** One thing to know, in a <dl>. */
export const Fact = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_1fr]">
    <dt className="font-semibold text-mute">{term}</dt>
    <dd className="min-w-0 text-lg leading-snug">{children}</dd>
  </div>
);
