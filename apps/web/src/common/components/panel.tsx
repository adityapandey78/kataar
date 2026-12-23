import type { ReactNode } from 'react';

/** Part of an organizer's page: a title, then rows straight on the ground, as the store sets its shelves. */
export function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-[-0.02em]">{title}</h2>
        {aside && <div className="figures text-mute">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line border-y border-line empty:hidden">{children}</ul>;
}

/** One line of a panel. Whatever can be done about it sits at its end. */
export function Row({ title, detail, action }: { title: ReactNode; detail?: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-1 py-3.5">
      <div className="min-w-0 grow basis-48">
        <p className="text-[1.0625rem] font-bold break-words">{title}</p>
        {detail && <p className="break-words text-mute">{detail}</p>}
      </div>
      {action && <div className="flex min-w-0 flex-wrap items-center gap-x-5">{action}</div>}
    </li>
  );
}
