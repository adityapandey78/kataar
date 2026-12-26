import type { ReactNode } from 'react';

export const Folded = ({
  showText,
  hideText,
  children,
}: {
  showText: string;
  hideText: string;
  children: ReactNode;
}) => (
  <details className="group mt-6">
    <summary className="btn w-full list-none" data-size="small">
      <span className="group-open:hidden">{showText}</span>
      <span className="hidden group-open:inline">{hideText}</span>
    </summary>
    {children}
  </details>
);
