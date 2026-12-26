import { useId } from 'react';
import { MAX_TICKETS_PER_HOLD } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Select } from '@/common/components/controls';
import { Switch } from '@/common/components/switch';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { plural } from '@/common/helpers/format';
import { changeMaxTickets } from '@/modules/shows/helpers/ticket-form';
import type { StepperProps, TicketsStepProps } from '@/modules/shows/types/components';

const MINUTES_TO_PAY = [5, 8, 10, 15, 30];

export const TicketLimits = ({ form, change }: Pick<TicketsStepProps, 'form' | 'change'>) => {
  const noteId = `${useId()}-person`;
  return (
    <div className="grid items-start gap-6 sm:grid-cols-2">
      <Stepper
        label="Most tickets in one order"
        value={form.maxTickets}
        min={1}
        onChange={(maxTickets) => change(changeMaxTickets(form, maxTickets))}
      />
      <div className="sm:row-span-2">
        <Stepper
          label="Most tickets for one person"
          value={form.limitPerPerson ? form.maxPerPerson : null}
          min={form.maxTickets}
          onChange={(maxPerPerson) => change({ maxPerPerson })}
        />
        <div className="mt-2">
          <Switch
            on={form.limitPerPerson}
            describedBy={noteId}
            onChange={(limitPerPerson) => change({ limitPerPerson })}
          >
            Limit per person
          </Switch>
        </div>
        <p id={noteId} className="mt-1 text-[0.9375rem] leading-snug text-mute">
          All orders of one account count together. Tickets sold at the box office do not count.
        </p>
      </div>
      <Select
        label="Time to pay"
        value={String(form.holdSeconds)}
        options={createTimeToPayOptions(form.holdSeconds)}
        hint="Seats go back on sale after this."
        onChange={(value) => change({ holdSeconds: Number(value) })}
      />
    </div>
  );
};

/** A draft made through the API may have a time of its own, which must survive being opened here. */
const createTimeToPayOptions = (currentSeconds: number) => {
  const usualSeconds = MINUTES_TO_PAY.map((minutes) => minutes * 60);
  return [...new Set([...usualSeconds, currentSeconds])]
    .toSorted((a, b) => a - b)
    .map((seconds) => ({
      value: String(seconds),
      label: seconds % 60 === 0 ? plural(seconds / 60, 'minute') : plural(seconds, 'second'),
    }));
};

const Stepper = ({ label, value, min, onChange }: StepperProps) => {
  const count = value ?? min;
  return (
    <fieldset aria-label={label} disabled={value === null}>
      <p aria-hidden className="mb-1.5 font-semibold">
        {label}
      </p>
      <div className="grid max-w-56 grid-cols-[3rem_1fr_3rem] items-center">
        <Button
          tone={BUTTON_TONE.QUIET}
          size={BUTTON_SIZE.SMALL}
          className="!px-0 !text-2xl"
          aria-label="One fewer"
          data-name=""
          disabled={count <= min}
          onClick={() => onChange(count - 1)}
        >
          <span aria-hidden>&minus;</span>
        </Button>
        <output className="display figures text-center text-3xl">{value ?? 'No limit'}</output>
        <Button
          tone={BUTTON_TONE.QUIET}
          size={BUTTON_SIZE.SMALL}
          className="!px-0 !text-2xl"
          aria-label="One more"
          data-name=""
          disabled={count >= MAX_TICKETS_PER_HOLD}
          onClick={() => onChange(count + 1)}
        >
          <span aria-hidden>+</span>
        </Button>
      </div>
    </fieldset>
  );
};
