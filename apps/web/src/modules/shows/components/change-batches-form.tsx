'use client';
import { useState } from 'react';
import { BATCH_CHANGE, type BatchChange, EVENT_ERROR } from '@kataar/shared';
import { formatDay } from '@/common/helpers/format';
import { wallClock } from '@/common/helpers/wall-clock';
import { useAction } from '@/common/hooks/use-action';
import { ApiError } from '@/common/services/api';
import type { Sales } from '@/common/types/services';
import { BatchFields } from '@/modules/shows/components/batch-fields';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { PriceField } from '@/modules/shows/components/price-field';
import { ALL_FIELDS } from '@/modules/shows/constants/form';
import { validateBatches } from '@/modules/shows/helpers/batch-errors';
import { keepLockedFields, toBatchesBody, toBatchRows } from '@/modules/shows/helpers/batch-form';
import {
  lockedBatchesNote,
  onlyTimesNote,
  onSaleBatchesNote,
  outdatedFormMessage,
} from '@/modules/shows/helpers/batch-text';
import { isDateOfSeries } from '@/modules/shows/helpers/cancel-text';
import { batchesSaved } from '@/modules/shows/helpers/detail-messages';
import { filterErrors, hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { minorToPrice, priceToMinor } from '@/modules/shows/helpers/price';
import { countPlaces } from '@/modules/shows/helpers/ticket-form';
import { useTouchedFields } from '@/modules/shows/hooks/use-touched-fields';
import type { BatchSales, ChangeBatchesFormProps } from '@/modules/shows/types/components';
import type { BatchOnSale, BatchRow } from '@/modules/shows/types/helpers';

export const ChangeBatchesForm = ({
  batches,
  sales: { show, now, sections },
  hourCycle,
  onSave,
  formRef,
  closeForm,
}: ChangeBatchesFormProps) => {
  const { timezone } = show.venue;
  // The page asks again meanwhile, and a row that went away would take with it what somebody has typed
  const [batchesWhenOpened] = useState(batches);
  const { ticketType } = batchesWhenOpened[0]!;
  const lastBatch = batchesWhenOpened.at(-1)!;
  const [rows, setRows] = useState(() => toBatchRows(batches, timezone));
  const [lastPrice, setLastPrice] = useState(() => minorToPrice(lastBatch.priceMinor));
  const { isTouched, leaveField } = useTouchedFields();
  const { busy, error, run } = useAction();

  const batchOf = ({ key }: BatchRow): BatchSales | undefined => batchesWhenOpened[key];
  const allowedChanges = rows.map((row) => batchOf(row)?.mayChange ?? BATCH_CHANGE.ALL);
  const lastPriceMinor = priceToMinor(lastPrice);
  const errors = validateBatches(rows, {
    lastPriceMinor,
    places: countPlaces(sections.filter((section) => section.ticketType === ticketType)),
    timezone,
    ...onlineSalesTimes(show),
    now: Date.parse(now),
    allowedChanges,
    savedOnSale: new Map(
      rows.flatMap((row): [number, BatchOnSale][] => {
        const batch = batchOf(row);
        return batch?.mayChange === BATCH_CHANGE.QUANTITY_AND_END
          ? [[row.key, toBatchOnSale(batches[row.key] ?? batch)]]
          : [];
      }),
    ),
  });
  const lastPriceError =
    lastPriceMinor === null ? 'Type a price.' : errors[`${rows.at(-1)!.key}.price`];

  const save = async () => {
    const messages = batchesSaved(show.name);
    const outdated = outdatedFormMessage(batchesWhenOpened, batches);
    if (outdated) {
      const refusal = new ApiError(409, EVENT_ERROR.CHANGED, outdated);
      return void run(() => Promise.reject(refusal), messages);
    }
    if (lastPriceMinor === null || !hasNoErrors(errors)) {
      return leaveField(ALL_FIELDS);
    }
    const changedBatches = toBatchesBody(rows, lastPriceMinor, timezone).map((batch, index) =>
      keepLockedFields(batch, batchOf(rows[index]!)),
    );
    if (await run(() => onSave(ticketType, batchesWhenOpened, changedBatches), messages)) {
      closeForm();
    }
  };
  return (
    <InlineForm
      formRef={formRef}
      className="mt-3 grid gap-5"
      busy={busy}
      error={error}
      onSave={() => void save()}
      onCancel={closeForm}
    >
      {isDateOfSeries(show) && (
        <p className="text-mute">
          Only for {formatDay(show.startsAt, timezone)}. The other dates keep their batches.
        </p>
      )}
      <LockedBatchNotes batches={batchesWhenOpened} />
      {lastBatch.mayChange === BATCH_CHANGE.ALL && (
        <div className="max-w-56">
          <PriceField
            label={`Price of ${lastBatch.name}`}
            value={lastPrice}
            error={lastPriceError}
            onChange={setLastPrice}
          />
        </div>
      )}
      <BatchFields
        label={`Batches of ${ticketType}`}
        rows={rows}
        lastPrice={lastPrice}
        errors={filterErrors(errors, (field) => isTouched(ALL_FIELDS) || isTouched(field))}
        leaveField={leaveField}
        onChange={setRows}
        latest={wallClock(show.startsAt, timezone).date}
        hourCycle={hourCycle}
        allowedChanges={allowedChanges}
      />
    </InlineForm>
  );
};

const LockedBatchNotes = ({ batches }: { batches: BatchSales[] }) => {
  const namesWith = (allowedChange: BatchChange) =>
    batches.filter(({ mayChange }) => mayChange === allowedChange).map(({ name }) => name);
  const locked = namesWith(BATCH_CHANGE.NOTHING);
  const onSale = namesWith(BATCH_CHANGE.QUANTITY_AND_END);
  const onlyTimes = namesWith(BATCH_CHANGE.TIMES);
  return (
    <>
      {locked.length > 0 && <p className="text-mute">{lockedBatchesNote(locked)}</p>}
      {onSale.length > 0 && <p className="text-mute">{onSaleBatchesNote(onSale)}</p>}
      {onlyTimes.length > 0 && <p className="text-mute">{onlyTimesNote(onlyTimes)}</p>}
    </>
  );
};

const onlineSalesTimes = ({ salesOpenAt, salesEndAt, startsAt }: Sales['show']) => ({
  salesOpen: salesOpenAt === null ? null : Date.parse(salesOpenAt),
  salesEnd: Date.parse(salesEndAt ?? startsAt),
});

const toBatchOnSale = ({ sold, held, endsAt }: BatchSales): BatchOnSale => ({
  taken: sold + held,
  endsAt: endsAt === null ? null : Date.parse(endsAt),
});
