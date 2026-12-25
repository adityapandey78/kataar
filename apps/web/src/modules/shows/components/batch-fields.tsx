import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { BATCH_CHANGE, type BatchChange, type HourCycle, MAX_TICKET_NAME } from '@kataar/shared';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import { Plus } from '@/common/components/icons';
import { Switch } from '@/common/components/switch';
import { TextButton } from '@/common/components/text-button';
import { todayIn } from '@/common/helpers/calendar';
import { formatPrice, plural } from '@/common/helpers/format';
import { BATCH_MOMENT, type BatchMoment } from '@/modules/shows/constants/form';
import { type BatchRow, mayAddRow, withRow } from '@/modules/shows/helpers/batch-form';
import { buyersPay, CURRENCY, priceToMinor } from '@/modules/shows/helpers/price';

export interface BatchFieldsProps {
  label: string;
  rows: BatchRow[];
  /** The price of the ticket, as typed, which is that of the last batch. */
  lastPrice: string;
  /** By row and field, as in "2.price". */
  errors: Record<string, string>;
  leaveField(field: string): void;
  onChange(edit: (rows: BatchRow[]) => BatchRow[]): void;
  /** The event's own day, the last one possible. */
  latest: string | null;
  hourCycle: HourCycle;
  /** On an event that is on sale, what of each row can still change. Left out: all of all. Rows come and go only behind those that stay. */
  changes?: BatchChange[];
}

/** The batches of one ticket, in the order they sell. The last one sells the rest at the ticket's price. */
export const BatchFields = ({
  label,
  rows,
  lastPrice,
  errors,
  leaveField,
  onChange,
  latest,
  hourCycle,
  changes = [],
}: BatchFieldsProps) => {
  const list = useRef<HTMLOListElement>(null);
  const adder = useRef<HTMLButtonElement>(null);
  const set = (key: number, part: Partial<BatchRow>) =>
    onChange((now) => now.map((row) => (row.key === key ? { ...row, ...part } : row)));
  const add = () => {
    // Drawn at once, so that the keyboard can go into the new row
    flushSync(() => onChange(withRow));
    list.current?.querySelector<HTMLInputElement>(':scope > li:nth-last-child(2) input')?.focus();
  };
  const remove = (key: number) => {
    flushSync(() => onChange((now) => now.filter((row) => row.key !== key)));
    adder.current?.focus();
  };
  return (
    <div className="mt-4">
      <ol ref={list} aria-label={label} className="grid gap-3">
        {rows.map((row, index) =>
          changes[index] === BATCH_CHANGE.NOTHING ? null : (
            <li key={row.key} className="rounded-xl p-4 shadow-[0_0_0_1px_var(--color-line)]">
              <BatchRowFields
                row={row}
                before={rows[index - 1]}
                isLast={index === rows.length - 1}
                mayChange={changes[index] ?? BATCH_CHANGE.ALL}
                lastPrice={lastPrice}
                errors={errors}
                latest={latest}
                hourCycle={hourCycle}
                onChange={(part) => set(row.key, part)}
                leaveField={(field) => leaveField(`${row.key}.${field}`)}
                // One batch before the last is the least: without it there is one price
                onRemove={
                  rows.length > 2 &&
                  index < rows.length - 1 &&
                  (changes[index] ?? BATCH_CHANGE.ALL) === BATCH_CHANGE.ALL
                    ? () => remove(row.key)
                    : undefined
                }
              />
            </li>
          ),
        )}
      </ol>
      {mayAddRow(rows) && (changes.at(-1) ?? BATCH_CHANGE.ALL) === BATCH_CHANGE.ALL && (
        <TextButton ref={adder} className="mt-2" onClick={add}>
          <Plus />
          Add a batch
        </TextButton>
      )}
    </div>
  );
};

interface RowProps extends Pick<BatchFieldsProps, 'lastPrice' | 'latest' | 'hourCycle'> {
  row: BatchRow;
  /** Undefined for the first one. */
  before: BatchRow | undefined;
  isLast: boolean;
  /** Of one that somebody has tickets of, the name and the price are read, not typed. */
  mayChange: BatchChange;
  /** Of all rows. */
  errors: Record<string, string>;
  onChange(part: Partial<BatchRow>): void;
  leaveField(field: string): void;
  /** Left out for one that has to stay. */
  onRemove?(): void;
}

const BatchRowFields = ({
  row,
  before,
  isLast,
  mayChange,
  lastPrice,
  errors,
  latest,
  hourCycle,
  onChange,
  leaveField,
  onRemove,
}: RowProps) => {
  const error = (field: string) => errors[`${row.key}.${field}`];
  const name = row.name.trim() || 'this batch';
  const priceMinor = priceToMinor(isLast ? lastPrice : row.price);
  const price = priceMinor === null ? 'As above' : formatPrice(priceMinor, CURRENCY);
  // One on sale keeps selling by number, or by its end alone
  const [hadNumber] = useState(row.quantity !== '');
  // The first one opens with the sales, and only software sets another time. Its switch stays, or turning it off would take it away under somebody's finger
  const isOnSale = mayChange === BATCH_CHANGE.QUANTITY_AND_END;
  const typesNumber = mayChange === BATCH_CHANGE.ALL || (isOnSale && hadNumber);
  const [everLater, setEverLater] = useState(row.opensLater);
  if (row.opensLater && !everLater) {
    setEverLater(true);
  }
  return (
    <fieldset aria-label={row.name.trim() || 'New batch'} className="grid gap-4">
      {mayChange !== BATCH_CHANGE.ALL ? (
        <div className="flex items-baseline justify-between gap-5">
          <p className="min-w-0">
            <span className="block font-bold break-words">{row.name}</span>
            {!isOnSale && row.quantity && (
              <span className="figures block text-[0.9375rem] text-mute">
                {plural(Number(row.quantity), 'ticket')}
              </span>
            )}
          </p>
          <p className="figures shrink-0 text-lg font-bold">{price}</p>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_9rem] items-start gap-4">
          <Field
            label="Batch name"
            value={row.name}
            maxLength={MAX_TICKET_NAME}
            autoComplete="off"
            error={error('name')}
            onChange={(event) => onChange({ name: event.target.value })}
            onBlur={() => leaveField('name')}
          />
          {isLast ? (
            <p>
              <span className="mb-1.5 block font-semibold">Price</span>
              <span className="figures flex min-h-12 items-center text-lg font-bold">{price}</span>
            </p>
          ) : (
            <Field
              label="Price"
              before="₹"
              value={row.price}
              hint={buyersPay(row.price)}
              inputMode="decimal"
              autoComplete="off"
              className="figures"
              error={error('price')}
              onChange={(event) => onChange({ price: event.target.value })}
              onBlur={() => leaveField('price')}
            />
          )}
        </div>
      )}
      {!isOnSale && (before || everLater) && (
        <div>
          <Switch on={row.opensLater} onChange={(opensLater) => onChange({ opensLater })}>
            Opens at a set time
          </Switch>
          {row.opensLater ? (
            <Moment
              day="Opening day"
              time="Opening time"
              of={BATCH_MOMENT.OPENS}
              {...{ row, error, latest, hourCycle, onChange, leaveField }}
            />
          ) : (
            <p className="text-[0.9375rem] text-mute">
              {before
                ? `Opens as soon as ${before.name.trim() || 'the batch before it'} is over.`
                : 'Opens when sales open.'}
            </p>
          )}
        </div>
      )}
      {isLast ? (
        <p className="text-[0.9375rem] leading-snug text-mute">
          The last batch sells what is left, at the price of the ticket, until online sales end.
        </p>
      ) : (
        <>
          {typesNumber && (
            <div className="max-w-56">
              <Field
                label="Tickets"
                hint={
                  isOnSale
                    ? 'With as many as are sold already, it is over.'
                    : 'Empty: no limit until it ends.'
                }
                value={row.quantity}
                inputMode="numeric"
                autoComplete="off"
                className="figures"
                error={error('quantity')}
                onChange={(event) => onChange({ quantity: event.target.value })}
                onBlur={() => leaveField('quantity')}
              />
            </div>
          )}
          <div>
            {isOnSale && (
              <Switch on={row.endsNow ?? false} onChange={(endsNow) => onChange({ endsNow })}>
                End it now
              </Switch>
            )}
            {row.endsNow && (
              <p className="text-[0.9375rem] text-mute">
                It is over as soon as you save. Whoever is paying at that moment keeps this price.
              </p>
            )}
            {/* One whose number stays empty needs its end, or the next one never opens */}
            {!row.endsNow && (mayChange === BATCH_CHANGE.ALL || hadNumber) && (
              <Switch on={row.ends} onChange={(ends) => onChange({ ends })}>
                Ends at a set time
              </Switch>
            )}
            {!row.endsNow && row.ends && (
              <Moment
                day="Last day"
                time="Ends at"
                of={BATCH_MOMENT.ENDS}
                {...{ row, error, latest, hourCycle, onChange, leaveField }}
              />
            )}
          </div>
        </>
      )}
      {onRemove && (
        <TextButton className="justify-self-start" aria-label={`Remove ${name}`} onClick={onRemove}>
          Remove
        </TextButton>
      )}
    </fieldset>
  );
};

interface MomentProps extends Pick<
  RowProps,
  'row' | 'latest' | 'hourCycle' | 'onChange' | 'leaveField'
> {
  day: string;
  time: string;
  of: BatchMoment;
  error(field: string): string | undefined;
}

const Moment = ({
  day,
  time,
  of,
  row,
  error,
  latest,
  hourCycle,
  onChange,
  leaveField,
}: MomentProps) => {
  const [dateField, timeField] = [`${of}Date`, `${of}Time`] as const;
  return (
    <div className="mt-2 grid items-start gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <DatePicker
        label={day}
        value={row[dateField]}
        min={todayIn()}
        max={latest ?? undefined}
        error={error(dateField)}
        onChange={(date) => {
          onChange({ [dateField]: date });
          // Another day can make a time that was chosen before too early or too late
          if (row[timeField]) {
            leaveField(timeField);
          }
        }}
      />
      <TimePicker
        label={time}
        value={row[timeField]}
        hourCycle={hourCycle}
        error={error(timeField)}
        onChange={(chosen) => {
          onChange({ [timeField]: chosen });
          leaveField(timeField);
        }}
      />
    </div>
  );
};
