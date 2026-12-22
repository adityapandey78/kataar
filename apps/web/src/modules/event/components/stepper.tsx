import { Button } from '@/common/components/button';

export function Stepper({ name, value, max, disabled, onChange }: { name: string; value: number; max: number; disabled: boolean; onChange(value: number): void }) {
  return (
    <fieldset aria-label={`Tickets for ${name}`} className="grid grid-cols-[3.25rem_1fr_3.25rem] items-center">
      <Button size="small" className="!px-0 !text-2xl" aria-label="One fewer" disabled={disabled || value === 0} onClick={() => onChange(value - 1)}>
        <span aria-hidden>&minus;</span>
      </Button>
      <output className={`display figures text-center text-3xl ${value === 0 ? 'text-faint' : ''}`}>{value}</output>
      <Button size="small" className="!px-0 !text-2xl" aria-label="One more" disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
        <span aria-hidden>+</span>
      </Button>
    </fieldset>
  );
}
