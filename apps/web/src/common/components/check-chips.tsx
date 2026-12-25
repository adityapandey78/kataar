import { type ReactNode, useId } from 'react';
import { Beneath } from '@/common/components/field';
import '@/common/components/controls.css';

interface Props<Value extends string> {
  legend: ReactNode;
  hint?: string;
  options: readonly Value[];
  chosen: readonly Value[];
  /** No more than this many. */
  most?: number;
  name(value: Value): string;
  /** What else to say of one, quietly. */
  note?(value: Value): string | undefined;
  onChange(chosen: Value[]): void;
}

/** One thing that is so or not. */
export const Chip = ({ on, disabled, onChange, children }: { on: boolean; disabled?: boolean; onChange(): void; children: ReactNode }) => (
  <label className="chip">
    <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={onChange} />
    {children}
  </label>
);

/** Any number out of a few, all of them in sight. */
export function CheckChips<Value extends string>({ legend, hint, options, chosen, most = options.length, name, note, onChange }: Props<Value>) {
  const id = useId();
  return (
    <fieldset className="min-w-0" aria-describedby={hint ? id : undefined}>
      <legend className="mb-2.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = chosen.includes(option);
          const more = note?.(option);
          return (
            <Chip key={option} on={on} disabled={!on && chosen.length >= most} onChange={() => onChange(on ? chosen.filter((other) => other !== option) : [...chosen, option])}>
              {name(option)}
              {more && <span className="font-normal text-mute">{more}</span>}
            </Chip>
          );
        })}
      </div>
      {hint && <Beneath id={id} hint={hint} />}
    </fieldset>
  );
}
