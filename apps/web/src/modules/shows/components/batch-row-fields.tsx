import { useState } from 'react';
import { BATCH_CHANGE, MAX_TICKET_NAME } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Switch } from '@/common/components/switch';
import { TextButton } from '@/common/components/text-button';
import { CURRENCY } from '@/common/constants/currency';
import { formatPrice, plural } from '@/common/helpers/format';
import { DayAndTimeFields } from '@/modules/shows/components/day-and-time-fields';
import { PriceField } from '@/modules/shows/components/price-field';
import { FORM_MOMENT } from '@/modules/shows/constants/form';
import { priceToMinor } from '@/modules/shows/helpers/price';
import type { BatchRowProps } from '@/modules/shows/types/components';

export const BatchRowFields = (props: BatchRowProps) => {
  const { row, previousRow, isLast, allowedChange, onRemove } = props;
  const name = row.name.trim();
  const isOnSale = allowedChange === BATCH_CHANGE.QUANTITY_AND_END;
  // The first one opens with the sales, and only software sets another time. Its switch stays, or turning it off would take it away under somebody's finger
  const [hasOpenedLater, setHasOpenedLater] = useState(row.opensLater);
  if (row.opensLater && !hasOpenedLater) {
    setHasOpenedLater(true);
  }
  return (
    <fieldset aria-label={name || 'New batch'} className="grid gap-4">
      {allowedChange === BATCH_CHANGE.ALL ? (
        <NameAndPriceFields {...props} />
      ) : (
        <SoldNameAndPrice {...props} />
      )}
      {!isOnSale && (previousRow || hasOpenedLater) && <OpeningOfBatch {...props} />}
      {isLast ? (
        <p className="text-[0.9375rem] leading-snug text-mute">
          The last batch sells what is left, at the price of the ticket, until online sales end.
        </p>
      ) : (
        <EndOfBatch {...props} />
      )}
      {onRemove && (
        <TextButton
          className="justify-self-start"
          aria-label={`Remove ${name || 'this batch'}`}
          onClick={onRemove}
        >
          Remove
        </TextButton>
      )}
    </fieldset>
  );
};

const priceText = ({ row, isLast, lastPrice }: BatchRowProps): string => {
  const priceMinor = priceToMinor(isLast ? lastPrice : row.price);
  return priceMinor === null ? 'As above' : formatPrice(priceMinor, CURRENCY);
};

const SoldNameAndPrice = (props: BatchRowProps) => {
  const { row, allowedChange } = props;
  const isOnSale = allowedChange === BATCH_CHANGE.QUANTITY_AND_END;
  return (
    <div className="flex items-baseline justify-between gap-5">
      <p className="min-w-0">
        <span className="block font-bold break-words">{row.name}</span>
        {!isOnSale && row.quantity && (
          <span className="figures block text-[0.9375rem] text-mute">
            {plural(Number(row.quantity), 'ticket')}
          </span>
        )}
      </p>
      <p className="figures shrink-0 text-lg font-bold">{priceText(props)}</p>
    </div>
  );
};

const NameAndPriceFields = (props: BatchRowProps) => {
  const { row, isLast, errors, onChange, leaveField } = props;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_9rem] items-start gap-4">
      <Field
        label="Batch name"
        value={row.name}
        maxLength={MAX_TICKET_NAME}
        autoComplete="off"
        error={errors.name}
        onChange={(event) => onChange({ name: event.target.value })}
        onBlur={() => leaveField('name')}
      />
      {isLast ? (
        <p>
          <span className="mb-1.5 block font-semibold">Price</span>
          <span className="figures flex min-h-12 items-center text-lg font-bold">
            {priceText(props)}
          </span>
        </p>
      ) : (
        <PriceField
          value={row.price}
          error={errors.price}
          onChange={(price) => onChange({ price })}
          onBlur={() => leaveField('price')}
        />
      )}
    </div>
  );
};

const OpeningOfBatch = (props: BatchRowProps) => {
  const { row, previousRow, errors, latest, hourCycle, onChange, leaveField } = props;
  return (
    <div>
      <Switch on={row.opensLater} onChange={(opensLater) => onChange({ opensLater })}>
        Opens at a set time
      </Switch>
      {row.opensLater ? (
        <DayAndTimeFields
          className="mt-2 gap-4"
          dayLabel="Opening day"
          timeLabel="Opening time"
          moment={FORM_MOMENT.OPENS}
          form={row}
          errors={errors}
          latest={latest}
          hourCycle={hourCycle}
          change={onChange}
          leaveField={leaveField}
        />
      ) : (
        <p className="text-[0.9375rem] text-mute">
          {previousRow
            ? `Opens as soon as ${previousRow.name.trim() || 'the batch before it'} is over.`
            : 'Opens when sales open.'}
        </p>
      )}
    </div>
  );
};

const EndOfBatch = (props: BatchRowProps) => {
  const { row, allowedChange, errors, latest, hourCycle, onChange, leaveField } = props;
  // One on sale keeps selling by number, or by its end alone
  const [hadQuantity] = useState(row.quantity !== '');
  const isOnSale = allowedChange === BATCH_CHANGE.QUANTITY_AND_END;
  const canChangeAll = allowedChange === BATCH_CHANGE.ALL;
  const canChangeQuantity = canChangeAll || (isOnSale && hadQuantity);
  return (
    <>
      {canChangeQuantity && (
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
            error={errors.quantity}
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
        {!row.endsNow && (canChangeAll || hadQuantity) && (
          <Switch on={row.ends} onChange={(ends) => onChange({ ends })}>
            Ends at a set time
          </Switch>
        )}
        {!row.endsNow && row.ends && (
          <DayAndTimeFields
            className="mt-2 gap-4"
            dayLabel="Last day"
            timeLabel="Ends at"
            moment={FORM_MOMENT.ENDS}
            form={row}
            errors={errors}
            latest={latest}
            hourCycle={hourCycle}
            change={onChange}
            leaveField={leaveField}
          />
        )}
      </div>
    </>
  );
};
