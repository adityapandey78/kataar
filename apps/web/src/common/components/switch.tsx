import type { ReactNode } from 'react';
import '@/common/components/controls.css';

interface Props {
  on: boolean;
  onChange(on: boolean): void;
  /** The id of what explains it. */
  describedBy?: string;
  children: ReactNode;
}

/** For something that is on or off, with its name beside it. */
export const Switch = ({ on, onChange, describedBy, children }: Props) => {
  return (
    <label className="flex min-h-11 items-center gap-4 text-[1.125rem] font-bold">
      <input
        type="checkbox"
        role="switch"
        className="switch"
        checked={on}
        aria-checked={on}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
      />
      {children}
    </label>
  );
};
