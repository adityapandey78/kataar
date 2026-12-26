import type { ReactNode } from 'react';

export const TicketsFrame = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto max-w-[84rem] px-5 pt-28 lg:px-10 lg:pt-36">{children}</div>
);
