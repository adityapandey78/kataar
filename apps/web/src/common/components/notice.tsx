import type { ReactNode } from 'react';

/** Something the buyer must read. Errors are announced; plain notes are not. */
export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <div role={error ? 'alert' : undefined} className={`flex items-start gap-3 border-l-4 py-2 pl-4 ${error ? 'border-alert text-alert' : 'border-ink text-ink'}`}>
      <div className="min-w-0 grow font-medium">{children}</div>
    </div>
  );
}
