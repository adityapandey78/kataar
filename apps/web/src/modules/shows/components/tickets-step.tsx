import { Switch } from '@/common/components/switch';
import { BOOKING_FEE } from '@/common/constants/booking-fee';
import { OpeningFields } from '@/modules/shows/components/opening-fields';
import { SalesEndFields } from '@/modules/shows/components/sales-end-fields';
import { SectionTicket } from '@/modules/shows/components/section-ticket';
import { TicketLimits } from '@/modules/shows/components/ticket-limits';
import { getFirstDay } from '@/modules/shows/helpers/form-times';
import { samePriceSet } from '@/modules/shows/helpers/form-undo-messages';
import { restorePrices, toTicketRows, toTicketTypes } from '@/modules/shows/helpers/ticket-form';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';
import type { TicketsStepProps } from '@/modules/shows/types/components';

export const TicketsStep = (props: TicketsStepProps) => {
  const { form, setForm, venue, errors, change, leaveField, hourCycle } = props;
  const offerUndo = useUndoOffer();
  const rows = toTicketRows(form, venue);
  // Sections with the same ticket name sell the same batches, which stand under the first of them
  const sectionsWithBatches = new Set(
    toTicketTypes(form, venue).map(({ sections }) => sections[0]!.id),
  );
  const setPriceForAll = (price: string) => {
    change({
      tickets: Object.fromEntries(rows.map(({ section, name }) => [section.id, { name, price }])),
    });
    offerUndo(
      samePriceSet(price, rows.length, () =>
        setForm((current) => ({
          ...current,
          tickets: restorePrices(current.tickets, form.tickets, price),
        })),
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
              <SectionTicket
                {...props}
                row={row}
                hasBatches={!form.free && sectionsWithBatches.has(row.section.id)}
                onUsePriceForAll={
                  index === 0 && rows.length > 1 && !form.free
                    ? () => setPriceForAll(row.price)
                    : undefined
                }
              />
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
      <TicketLimits form={form} change={change} />
      <div className="mt-3 grid gap-6 border-t border-line pt-7">
        <OpeningFields
          form={form}
          errors={errors}
          change={change}
          leaveField={leaveField}
          hourCycle={hourCycle}
          latest={getFirstDay(form)}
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
