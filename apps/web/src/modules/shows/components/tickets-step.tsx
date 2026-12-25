import { type Dispatch, type SetStateAction, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type HourCycle, MAX_TICKET_NAME, MAX_TICKETS_PER_HOLD } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Select } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import { Switch } from '@/common/components/switch';
import { TextButton } from '@/common/components/text-button';
import { BOOKING_FEE } from '@/common/constants/booking-fee';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { formatCount, plural } from '@/common/helpers/format';
import { OpeningFields } from '@/modules/shows/components/opening-fields';
import { SalesEndFields } from '@/modules/shows/components/sales-end-fields';
import { TicketBatches } from '@/modules/shows/components/ticket-batches';
import { edited, under } from '@/modules/shows/helpers/batch-form';
import {
  canSellFewer,
  type EventForm,
  pricesBack,
  type TicketRow,
  ticketRows,
  ticketTypes,
  withMaxTickets,
} from '@/modules/shows/helpers/event-form';
import { firstDayOf } from '@/modules/shows/helpers/form-times';
import { buyersPay } from '@/modules/shows/helpers/price';
import { samePrice } from '@/modules/shows/helpers/says';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';
import type { Venue } from '@/modules/shows/services/shows-api';
import type { StepProps } from '@/modules/shows/types';

const PAY_MINUTES = [5, 8, 10, 15, 30];

interface Props extends StepProps {
  form: EventForm;
  /** From what the form is by then: Undo comes after more has been typed. */
  setForm: Dispatch<SetStateAction<EventForm>>;
  venue: Venue;
  hourCycle: HourCycle;
}

export const TicketsStep = ({
  form,
  setForm,
  venue,
  errors,
  change,
  leaveField,
  hourCycle,
}: Props) => {
  const id = useId();
  const offerUndo = useUndoOffer();
  const rows = ticketRows(form, venue);
  const set = (row: TicketRow, part: Partial<Pick<TicketRow, 'name' | 'price'>>) =>
    change({
      tickets: { ...form.tickets, [row.section.id]: { name: row.name, price: row.price, ...part } },
    });
  // Sections with the same ticket name sell the same batches, which stand under the first of them
  const firsts = new Set(ticketTypes(form, venue).map(({ sections }) => sections[0]!.id));
  const priceForAll = (price: string) => {
    change({
      tickets: Object.fromEntries(rows.map(({ section, name }) => [section.id, { name, price }])),
    });
    offerUndo(
      samePrice(price, rows.length, () =>
        setForm((now) => ({ ...now, tickets: pricesBack(now.tickets, form.tickets, price) })),
      ),
    );
  };
  return (
    <>
      <Switch on={form.free} onChange={(free) => change({ free })}>
        This event is free
      </Switch>
      {errors.tickets && <p className="font-medium text-alert">{errors.tickets}</p>}
      <div>
        <ul className="divide-y divide-line border-y border-line">
          {rows.map((row, index) => (
            <li key={row.section.id} className="py-5">
              <fieldset aria-label={row.section.name}>
                <p className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="text-[1.125rem] font-bold">{row.section.name}</span>
                  <span className="figures text-mute">{plural(row.section.capacity, 'place')}</span>
                </p>
                <div className="grid grid-cols-[minmax(0,1fr)_9rem] items-start gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <Field
                    label="Ticket name"
                    value={row.name}
                    maxLength={MAX_TICKET_NAME}
                    autoComplete="off"
                    error={errors[`ticket:${row.section.id}`]}
                    onChange={(event) => set(row, { name: event.target.value })}
                    onBlur={() => leaveField(`ticket:${row.section.id}`)}
                  />
                  {!form.free && (
                    <Field
                      label="Price"
                      before="₹"
                      value={row.price}
                      hint={buyersPay(row.price)}
                      inputMode="decimal"
                      autoComplete="off"
                      className="figures"
                      error={errors[`price:${row.section.id}`]}
                      onChange={(event) => set(row, { price: event.target.value })}
                      onBlur={() => leaveField(`price:${row.section.id}`)}
                    />
                  )}
                </div>
                {canSellFewer(row.section) && (
                  <FewerPlaces
                    section={row.section.name}
                    most={row.most}
                    typed={form.places[row.section.id]}
                    error={errors[`places:${row.section.id}`]}
                    onChange={(places) =>
                      change((now) => ({ places: { ...now.places, [row.section.id]: places } }))
                    }
                    onBlur={() => leaveField(`places:${row.section.id}`)}
                  />
                )}
                {index === 0 && rows.length > 1 && !form.free && (
                  <TextButton
                    className="mt-2"
                    disabled={!row.price.trim()}
                    onClick={() => priceForAll(row.price)}
                  >
                    Use this price for all
                  </TextButton>
                )}
                {!form.free && firsts.has(row.section.id) && (
                  <TicketBatches
                    ticket={row.name.trim()}
                    lastPrice={row.price}
                    rows={form.batches[row.section.id]}
                    errors={under(errors, `batch:${row.section.id}:`)}
                    leaveField={(field) => leaveField(`batch:${row.section.id}:${field}`)}
                    onChange={(edit) =>
                      setForm((now) => ({
                        ...now,
                        batches: edited(now.batches, row.section.id, edit),
                      }))
                    }
                    latest={firstDayOf(form)}
                    hourCycle={hourCycle}
                  />
                )}
              </fieldset>
            </li>
          ))}
        </ul>
        {!form.free && (
          <p className="mt-4 text-mute">
            On top of your price, buyers pay a {BOOKING_FEE} booking fee with GST. What Kataar
            charges you comes out of your price.
          </p>
        )}
      </div>
      <div className="grid items-start gap-6 sm:grid-cols-2">
        <Amount
          label="Most tickets in one order"
          value={form.maxTickets}
          min={1}
          onChange={(maxTickets) => change(withMaxTickets(form, maxTickets))}
        />
        <div className="sm:row-span-2">
          <Amount
            label="Most tickets for one person"
            value={form.limitPerPerson ? form.maxPerPerson : null}
            min={form.maxTickets}
            onChange={(maxPerPerson) => change({ maxPerPerson })}
          />
          <div className="mt-2">
            <Switch
              on={form.limitPerPerson}
              describedBy={`${id}-person`}
              onChange={(limitPerPerson) => change({ limitPerPerson })}
            >
              Limit per person
            </Switch>
          </div>
          <p id={`${id}-person`} className="mt-1 text-[0.9375rem] leading-snug text-mute">
            All orders of one account count together. Tickets sold at the box office do not count.
          </p>
        </div>
        <Select
          label="Time to pay"
          value={String(form.holdSeconds)}
          options={payOptions(form.holdSeconds)}
          hint="Seats go back on sale after this."
          onChange={(value) => change({ holdSeconds: Number(value) })}
        />
      </div>
      <div className="mt-3 grid gap-6 border-t border-line pt-7">
        <OpeningFields
          form={form}
          errors={errors}
          change={change}
          leaveField={leaveField}
          latest={firstDayOf(form)}
          hourCycle={hourCycle}
        />
        <SalesEndFields
          form={form}
          errors={errors}
          change={change}
          leaveField={leaveField}
          hourCycle={hourCycle}
        />
      </div>
    </>
  );
};

/** A part of a section can be kept back: for the band's guests, or because the ground takes fewer tonight. */
const FewerPlaces = ({
  section,
  most,
  typed,
  error,
  onChange,
  onBlur,
}: {
  section: string;
  most: number;
  typed: string | undefined;
  error?: string;
  onChange(places: string): void;
  onBlur(): void;
}) => {
  const [open, setOpen] = useState(typed !== undefined);
  const field = useRef<HTMLDivElement>(null);
  if (!open) {
    return (
      <TextButton
        className="mt-2 mr-6"
        aria-label={`Sell fewer places of ${section}`}
        onClick={() => {
          flushSync(() => setOpen(true));
          field.current?.querySelector('input')?.focus();
        }}
      >
        Sell fewer places
      </TextButton>
    );
  }
  return (
    <div ref={field} className="mt-4 max-w-xs">
      <Field
        label="Places to sell"
        value={typed ?? ''}
        inputMode="numeric"
        autoComplete="off"
        className="figures"
        hint={`Empty: all ${formatCount(most)}.`}
        error={error}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </div>
  );
};

/** A draft made through the API may have a time of its own, which must survive being opened here. */
const payOptions = (current: number) => {
  const seconds = PAY_MINUTES.map((minutes) => minutes * 60);
  return (
    seconds.includes(current) ? seconds : [...seconds, current].toSorted((a, b) => a - b)
  ).map((value) => ({
    value: String(value),
    label: value % 60 === 0 ? plural(value / 60, 'minute') : plural(value, 'second'),
  }));
};

/** `value` null: no limit, and nothing to count. */
const Amount = ({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: number | null;
  min: number;
  onChange(value: number): void;
}) => {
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
