'use client';
import { useState } from 'react';
import {
  BATCH_CHANGE,
  type BatchChange,
  EVENT_ERROR,
  type HourCycle,
  type Json,
  type TicketBatch,
} from '@kataar/shared';
import { BatchList } from '@/common/components/batch-list';
import { Field } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { batchLines } from '@/common/helpers/batch-words';
import { formatCount, formatDay } from '@/common/helpers/format';
import { wallClock } from '@/common/helpers/wall-clock';
import { useAction } from '@/common/hooks/use-action';
import { ApiError } from '@/common/services/api';
import type { Sales } from '@/common/services/sales';
import { BatchFields } from '@/modules/shows/components/batch-fields';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import {
  asItStays,
  batchErrors,
  batchesToSend,
  type BatchOnSale,
  type BatchRow,
  type ChangedBatch,
  lessInWords,
  onlyTimesInWords,
  onSaleInWords,
  rowsFrom,
  staysInWords,
} from '@/modules/shows/helpers/batch-form';
import { isOneDate } from '@/modules/shows/helpers/cancel-words';
import { isEmpty, only, placesOf } from '@/modules/shows/helpers/event-form';
import { buyersPay, minorToPrice, priceToMinor } from '@/modules/shows/helpers/price';
import { batchesSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

type BatchSales = Sales['batches'][number];
type Batch = Json<TicketBatch>;

interface Props {
  sales: Sales;
  mayChange: boolean;
  hourCycle: HourCycle;
  /** `seen`: as they were when the form was opened. */
  onSave(ticketType: string, seen: Batch[], batches: ChangedBatch[]): Promise<unknown>;
}

/** What each batch has sold, and a form to change what still can: all of one to come, and the number and end of one that is on sale. */
export const BatchesPanel = ({ sales, ...rest }: Props) => {
  if (sales.batches.length === 0) {
    return null;
  }
  return (
    <Panel title="Batches">
      <div className="divide-y divide-line border-y border-line">
        {[...Map.groupBy(sales.batches, ({ ticketTypeId }) => ticketTypeId).values()].map(
          (batches) => (
            <TicketType key={batches[0]!.ticketTypeId} batches={batches} sales={sales} {...rest} />
          ),
        )}
      </div>
    </Panel>
  );
};

interface TypedBatches {
  rows: BatchRow[];
  lastPrice: string;
  seen: BatchSales[];
}

const TicketType = ({
  batches,
  sales,
  mayChange,
  hourCycle,
  onSave,
}: Props & { batches: BatchSales[] }) => {
  // Null while nobody is changing it
  const [form, setForm] = useState<TypedBatches | null>(null);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const { busy, error, run, clearError } = useAction();
  const { form: fields, opener } = useInPlace(form !== null);

  const { show, now, sections } = sales;
  const { timezone } = show.venue;
  // A form stays as it was opened: a row that went away meanwhile would take with it what somebody has typed
  const known = form?.seen ?? batches;
  const [{ ticketType, currency }, last] = [known[0]!, known.at(-1)!];
  const namesOf = (what: BatchChange) =>
    known.filter(({ mayChange: which }) => which === what).map(({ name }) => name);
  const [over, onSale, sold] = [
    namesOf(BATCH_CHANGE.NOTHING),
    namesOf(BATCH_CHANGE.QUANTITY_AND_END),
    namesOf(BATCH_CHANGE.TIMES),
  ];
  const heading = <h3 className="text-[1.0625rem] font-bold break-words">{ticketType}</h3>;

  if (!form) {
    const lines = batchLines(
      batches,
      { currency, timezone, salesOpenAt: show.salesOpenAt },
      Date.parse(now),
    );
    return (
      <section aria-label={ticketType} className="py-4">
        <div className="flex items-baseline justify-between gap-4">
          {heading}
          {mayChange && over.length < batches.length && (
            <ChangeButton
              ref={opener}
              what={`the batches of ${ticketType}`}
              onClick={() =>
                setForm({
                  rows: rowsFrom(batches, timezone),
                  lastPrice: minorToPrice(last.priceMinor),
                  seen: batches,
                })
              }
            />
          )}
        </div>
        <BatchList
          label={`Batches of ${ticketType}`}
          lines={lines.map((line, index) => ({ ...line, detail: soldWords(batches[index]!) }))}
        />
      </section>
    );
  }

  const { rows, lastPrice, seen } = form;
  const wasOf = ({ key }: BatchRow): BatchSales | undefined => seen[key];
  const changes = rows.map((row) => wasOf(row)?.mayChange ?? BATCH_CHANGE.ALL);
  const errors = batchErrors(rows, {
    lastPriceMinor: priceToMinor(lastPrice),
    places: placesOf(sections.filter((section) => section.ticketType === ticketType)),
    timezone,
    salesOpen: show.salesOpenAt === null ? null : Date.parse(show.salesOpenAt),
    salesEnd: Date.parse(show.salesEndAt ?? show.startsAt),
    now: Date.parse(now),
    changes,
    onSale: new Map(
      rows.flatMap((row): [number, BatchOnSale][] => {
        const batch = wasOf(row);
        return batch?.mayChange === BATCH_CHANGE.QUANTITY_AND_END
          ? [[row.key, takenNow(batches[row.key] ?? batch)]]
          : [];
      }),
    ),
  });
  const lastField = `${rows.at(-1)!.key}.price`;
  const lastError = priceToMinor(lastPrice) === null ? 'Type a price.' : errors[lastField];
  const stop = () => {
    clearError();
    setLeft(new Set());
    setForm(null);
  };
  return (
    <section aria-label={ticketType} className="py-4">
      {heading}
      <form
        ref={fields}
        className="mt-3 grid gap-5"
        onSubmit={async (event) => {
          event.preventDefault();
          const less = lessInWords(seen, batches);
          if (less) {
            return void run(
              () => Promise.reject(new ApiError(409, EVENT_ERROR.CHANGED, less)),
              batchesSaved(show.name),
            );
          }
          const lastPriceMinor = priceToMinor(lastPrice);
          if (lastPriceMinor === null || !isEmpty(errors)) {
            return setLeft(new Set([ALL]));
          }
          const typed = batchesToSend(rows, lastPriceMinor, timezone);
          if (
            await run(
              () =>
                onSave(
                  ticketType,
                  seen,
                  typed.map((batch, index) => asItStays(batch, wasOf(rows[index]!))),
                ),
              batchesSaved(show.name),
            )
          ) {
            stop();
          }
        }}
      >
        {isOneDate(show) && (
          <p className="text-mute">
            Only for {formatDay(show.startsAt, timezone)}. The other dates keep their batches.
          </p>
        )}
        {over.length > 0 && <p className="text-mute">{staysInWords(over)}</p>}
        {onSale.length > 0 && <p className="text-mute">{onSaleInWords(onSale)}</p>}
        {sold.length > 0 && <p className="text-mute">{onlyTimesInWords(sold)}</p>}
        {last.mayChange === BATCH_CHANGE.ALL && (
          <div className="max-w-56">
            <Field
              label={`Price of ${last.name}`}
              before="₹"
              value={lastPrice}
              hint={buyersPay(lastPrice)}
              inputMode="decimal"
              autoComplete="off"
              className="figures"
              error={lastError}
              onChange={(event) => setForm({ ...form, lastPrice: event.target.value })}
            />
          </div>
        )}
        <BatchFields
          label={`Batches of ${ticketType}`}
          rows={rows}
          lastPrice={lastPrice}
          errors={only(errors, (field) => left.has(ALL) || left.has(field))}
          leaveField={(field) => setLeft((known) => new Set(known).add(field))}
          onChange={(edit) =>
            setForm((current) => current && { ...current, rows: edit(current.rows) })
          }
          latest={wallClock(show.startsAt, timezone).date}
          hourCycle={hourCycle}
          changes={changes}
        />
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel busy={busy} disabled={false} onCancel={stop} />
      </form>
    </section>
  );
};

/** Somebody has pressed Save, so everything that is wrong is said. */
const ALL = 'all';

const takenNow = ({ sold, held, endsAt }: BatchSales): BatchOnSale => ({
  taken: sold + held,
  endsAt: endsAt === null ? null : Date.parse(endsAt),
});

const soldWords = ({ sold, held, quantity }: BatchSales) =>
  `${formatCount(sold)}${quantity === null ? '' : ` of ${formatCount(quantity)}`} sold${held > 0 ? `, ${formatCount(held)} being paid for` : ''}`;
