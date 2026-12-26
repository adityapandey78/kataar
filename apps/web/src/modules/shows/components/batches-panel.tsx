'use client';
import { BATCH_CHANGE } from '@kataar/shared';
import { BatchList } from '@/common/components/batch-list';
import { Panel } from '@/common/components/panel';
import { batchLines } from '@/common/helpers/batch-text';
import { formatCount } from '@/common/helpers/format';
import { ChangeBatchesForm } from '@/modules/shows/components/change-batches-form';
import { ChangeButton } from '@/modules/shows/components/inline-form';
import { useInlineEdit } from '@/modules/shows/hooks/use-inline-edit';
import type { BatchesPanelProps, BatchSales } from '@/modules/shows/types/components';

export const BatchesPanel = ({ sales, ...rest }: BatchesPanelProps) => {
  if (sales.batches.length === 0) {
    return null;
  }
  const batchesByTicket = Map.groupBy(sales.batches, ({ ticketTypeId }) => ticketTypeId);
  return (
    <Panel title="Batches">
      <div className="divide-y divide-line border-y border-line">
        {[...batchesByTicket].map(([ticketTypeId, batches]) => (
          <TicketBatchSales key={ticketTypeId} batches={batches} sales={sales} {...rest} />
        ))}
      </div>
    </Panel>
  );
};

const TicketBatchSales = (props: BatchesPanelProps & { batches: BatchSales[] }) => {
  const {
    batches,
    sales: { show, now },
    mayChange,
  } = props;
  const { isOpen, openForm, closeForm, formRef, openerRef } = useInlineEdit();
  const { ticketType, currency } = batches[0]!;
  const heading = <h3 className="text-[1.0625rem] font-bold break-words">{ticketType}</h3>;
  if (isOpen) {
    return (
      <section aria-label={ticketType} className="py-4">
        {heading}
        <ChangeBatchesForm {...props} formRef={formRef} closeForm={closeForm} />
      </section>
    );
  }

  const canStillChange = batches.some((batch) => batch.mayChange !== BATCH_CHANGE.NOTHING);
  const lines = batchLines(
    batches,
    { currency, timezone: show.venue.timezone, salesOpenAt: show.salesOpenAt },
    Date.parse(now),
  );
  return (
    <section aria-label={ticketType} className="py-4">
      <div className="flex items-baseline justify-between gap-4">
        {heading}
        {mayChange && canStillChange && (
          <ChangeButton ref={openerRef} what={`the batches of ${ticketType}`} onClick={openForm} />
        )}
      </div>
      <BatchList
        label={`Batches of ${ticketType}`}
        lines={lines.map((line, index) => ({ ...line, detail: soldText(batches[index]!) }))}
      />
    </section>
  );
};

const soldText = ({ sold, held, quantity }: BatchSales) => {
  const total = quantity === null ? '' : ` of ${formatCount(quantity)}`;
  const beingPaid = held > 0 ? `, ${formatCount(held)} being paid for` : '';
  return `${formatCount(sold)}${total} sold${beingPaid}`;
};
