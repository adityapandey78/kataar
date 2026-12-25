import { type ReactNode, useId } from 'react';
import { Beneath } from '@/common/components/field';
import type { CheckChipsProps, RadioProps } from '@/common/types/components';
import '@/common/components/controls.css';

/** One thing that is so or not. */
export const Chip = ({
  on,
  disabled,
  onChange,
  children,
}: {
  on: boolean;
  disabled?: boolean;
  onChange(): void;
  children: ReactNode;
}) => (
  <label className="chip">
    <input
      type="checkbox"
      className="sr-only"
      checked={on}
      disabled={disabled}
      onChange={onChange}
    />
    {children}
  </label>
);

/** Any number out of a few, all of them in sight. */
export const CheckChips = <Value extends string>({
  legend,
  hint,
  options,
  chosen,
  most = options.length,
  name,
  note,
  onChange,
}: CheckChipsProps<Value>) => {
  const id = useId();
  return (
    <fieldset className="min-w-0" aria-describedby={hint ? id : undefined}>
      <legend className="mb-2.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = chosen.includes(option);
          const more = note?.(option);
          return (
            <Chip
              key={option}
              on={on}
              disabled={!on && chosen.length >= most}
              onChange={() =>
                onChange(on ? chosen.filter((other) => other !== option) : [...chosen, option])
              }
            >
              {name(option)}
              {more && <span className="font-normal text-mute">{more}</span>}
            </Chip>
          );
        })}
      </div>
      {hint && <Beneath id={id} hint={hint} />}
    </fieldset>
  );
};

/** One out of a few, all of them in sight. Below others it keeps its distance. */
export const RadioChips = <Value extends string>({
  legend,
  hint,
  value,
  options,
  name,
  onChange,
}: RadioProps<Value>) => {
  const id = useId();
  return (
    <fieldset
      className="mt-5 min-w-0 first:mt-0"
      aria-describedby={hint ? `${id}-hint` : undefined}
    >
      <legend className="mb-2.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option} className="chip">
            <input
              type="radio"
              name={id}
              className="sr-only"
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {name(option)}
          </label>
        ))}
      </div>
      {hint && <Beneath id={`${id}-hint`} hint={hint} />}
    </fieldset>
  );
};
