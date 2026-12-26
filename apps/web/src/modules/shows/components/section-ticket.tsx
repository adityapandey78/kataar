import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MAX_TICKET_NAME } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { TextButton } from '@/common/components/text-button';
import { formatCount, plural } from '@/common/helpers/format';
import { PriceField } from '@/modules/shows/components/price-field';
import { TicketBatches } from '@/modules/shows/components/ticket-batches';
import { editBatches } from '@/modules/shows/helpers/batch-form';
import { errorsWithPrefix } from '@/modules/shows/helpers/field-errors';
import { getFirstDay } from '@/modules/shows/helpers/form-times';
import { canLimitPlaces } from '@/modules/shows/helpers/ticket-form';
import type { PlaceLimitProps, SectionTicketProps } from '@/modules/shows/types/components';
import type { TicketRow } from '@/modules/shows/types/helpers';

export const SectionTicket = (props: SectionTicketProps) => {
  const { row, form, setForm, errors, change, leaveField, hourCycle } = props;
  const { hasBatches, onUsePriceForAll } = props;
  const { section, maxPlaces } = row;
  return (
    <fieldset aria-label={section.name}>
      <p className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-[1.125rem] font-bold">{section.name}</span>
        <span className="figures text-mute">{plural(section.capacity, 'place')}</span>
      </p>
      <NameAndPriceFields {...props} />
      {canLimitPlaces(section) && (
        <PlaceLimit
          sectionName={section.name}
          maxPlaces={maxPlaces}
          value={form.placeLimits[section.id]}
          error={errors[`places:${section.id}`]}
          onChange={(places) =>
            change((current) => ({
              placeLimits: { ...current.placeLimits, [section.id]: places },
            }))
          }
          onBlur={() => leaveField(`places:${section.id}`)}
        />
      )}
      {onUsePriceForAll && (
        <TextButton className="mt-2" disabled={!row.price.trim()} onClick={onUsePriceForAll}>
          Use this price for all
        </TextButton>
      )}
      {hasBatches && (
        <TicketBatches
          ticketName={row.name.trim()}
          lastPrice={row.price}
          rows={form.batches[section.id]}
          errors={errorsWithPrefix(errors, `batch:${section.id}:`)}
          leaveField={(field) => leaveField(`batch:${section.id}:${field}`)}
          onChange={(edit) =>
            setForm((current) => ({
              ...current,
              batches: editBatches(current.batches, section.id, edit),
            }))
          }
          latest={getFirstDay(form)}
          hourCycle={hourCycle}
        />
      )}
    </fieldset>
  );
};

const NameAndPriceFields = ({
  row: { section, name, price },
  form,
  errors,
  change,
  leaveField,
}: SectionTicketProps) => {
  const nameField = `ticket:${section.id}`;
  const priceField = `price:${section.id}`;
  const changeTicket = (part: Partial<Pick<TicketRow, 'name' | 'price'>>) =>
    change({ tickets: { ...form.tickets, [section.id]: { name, price, ...part } } });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_9rem] items-start gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
      <Field
        label="Ticket name"
        value={name}
        maxLength={MAX_TICKET_NAME}
        autoComplete="off"
        error={errors[nameField]}
        onChange={(event) => changeTicket({ name: event.target.value })}
        onBlur={() => leaveField(nameField)}
      />
      {!form.free && (
        <PriceField
          value={price}
          error={errors[priceField]}
          onChange={(typedPrice) => changeTicket({ price: typedPrice })}
          onBlur={() => leaveField(priceField)}
        />
      )}
    </div>
  );
};

const PlaceLimit = ({
  sectionName,
  maxPlaces,
  value,
  error,
  onChange,
  onBlur,
}: PlaceLimitProps) => {
  const [isOpen, setIsOpen] = useState(value !== undefined);
  const fieldRef = useRef<HTMLDivElement>(null);
  const open = () => {
    flushSync(() => setIsOpen(true));
    fieldRef.current?.querySelector('input')?.focus();
  };
  if (!isOpen) {
    return (
      <TextButton
        className="mt-2 mr-6"
        aria-label={`Sell fewer places of ${sectionName}`}
        onClick={open}
      >
        Sell fewer places
      </TextButton>
    );
  }
  return (
    <div ref={fieldRef} className="mt-4 max-w-xs">
      <Field
        label="Places to sell"
        value={value ?? ''}
        inputMode="numeric"
        autoComplete="off"
        className="figures"
        hint={`Empty: all ${formatCount(maxPlaces)}.`}
        error={error}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </div>
  );
};
