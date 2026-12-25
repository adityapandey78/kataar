import type { ReactNode } from 'react';

/** What to do before seats can be chosen. In the page, not floating over it, so it never covers the map. */
export const Prompt = ({ text, children }: { text: ReactNode; children: ReactNode }) => {
  return (
    <div className="mt-6 grid gap-4 rounded-xl bg-lifted p-5 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line)] lg:grid-cols-[1fr_auto] lg:items-center lg:gap-8 lg:py-4 lg:pr-4 lg:pl-6">
      <p className="min-w-0 leading-snug font-medium">{text}</p>
      {children}
    </div>
  );
};
