import { Button } from '@/common/components/button';
import { Minus, Plus } from '@/common/components/icons';
import { BUTTON_SIZE } from '@/common/constants/looks';

export const Stepper = ({
  name,
  value,
  max,
  disabled,
  onChange,
}: {
  name: string;
  value: number;
  max: number;
  disabled: boolean;
  onChange(value: number): void;
}) => {
  return (
    <fieldset
      aria-label={`Tickets for ${name}`}
      className="grid grid-cols-[3.25rem_1fr_3.25rem] items-center"
    >
      <Button
        size={BUTTON_SIZE.SMALL}
        className="!px-0"
        aria-label="One fewer"
        data-name=""
        disabled={disabled || value === 0}
        onClick={() => onChange(value - 1)}
      >
        <Minus />
      </Button>
      <output className={`display figures text-center text-3xl ${value === 0 ? 'text-faint' : ''}`}>
        {value}
      </output>
      <Button
        size={BUTTON_SIZE.SMALL}
        className="!px-0"
        aria-label="One more"
        data-name=""
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus />
      </Button>
    </fieldset>
  );
};
