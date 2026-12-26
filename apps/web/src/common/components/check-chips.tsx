import { type ReactNode, useId } from 'react';
import { FieldHelpText } from '@/common/components/field';
import type { CheckChipsProps, OptionCardsProps, RadioProps } from '@/common/types/components';
import '@/common/components/controls.css';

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

export const CheckChips = <Value extends string>({
  legend,
  hint,
  options,
  chosen,
  max = options.length,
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
          const isChosen = chosen.includes(option);
          const optionNote = note?.(option);
          return (
            <Chip
              key={option}
              on={isChosen}
              disabled={!isChosen && chosen.length >= max}
              onChange={() =>
                onChange(
                  isChosen ? chosen.filter((other) => other !== option) : [...chosen, option],
                )
              }
            >
              {name(option)}
              {optionNote && <span className="font-normal text-mute">{optionNote}</span>}
            </Chip>
          );
        })}
      </div>
      {hint && <FieldHelpText id={id} hint={hint} />}
    </fieldset>
  );
};

export const RadioChips = <Value extends string>({
  ref,
  legend,
  hint,
  value,
  options,
  disabled,
  name,
  onChange,
}: RadioProps<Value>) => {
  const id = useId();
  return (
    <fieldset
      ref={ref}
      disabled={disabled}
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
      {hint && <FieldHelpText id={`${id}-hint`} hint={hint} />}
    </fieldset>
  );
};

/** One of a few, with room to say what each means. The fieldset around them gives them their name. */
export const OptionCards = <Value extends string | boolean>({
  options,
  value,
  className = '',
  onChange,
}: OptionCardsProps<Value>) => {
  const groupId = useId();
  return (
    <div className={`grid gap-2 ${className}`}>
      {options.map(({ value: option, name, means }) => {
        const id = `${groupId}-${option}`;
        return (
          <label key={id} className="option-card">
            <input
              type="radio"
              name={groupId}
              aria-labelledby={means && `${id}-name`}
              aria-describedby={means && `${id}-means`}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {means ? (
              <span className="min-w-0">
                <strong id={`${id}-name`} className="block">
                  {name}
                </strong>
                <span id={`${id}-means`} className="block text-[0.9375rem] leading-snug text-mute">
                  {means}
                </span>
              </span>
            ) : (
              <span className="font-semibold">{name}</span>
            )}
          </label>
        );
      })}
    </div>
  );
};
