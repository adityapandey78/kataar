import { useId } from 'react';
import { Switch } from '@/common/components/switch';
import { BatchFields } from '@/modules/shows/components/batch-fields';
import { firstRows } from '@/modules/shows/helpers/batch-form';
import type { TicketBatchesProps } from '@/modules/shows/types/components';

/** For one ticket: at one price, or in batches that cost more one after the other. */
export const TicketBatches = ({ ticket, rows, onChange, ...fields }: TicketBatchesProps) => {
  const id = useId();
  return (
    <div className="mt-3">
      <Switch
        on={rows !== undefined}
        describedBy={`${id}-note`}
        onChange={(on) => onChange(() => (on ? firstRows() : null))}
      >
        Sell in batches
      </Switch>
      <p id={`${id}-note`} className="mt-1 max-w-xl text-[0.9375rem] leading-snug text-mute">
        A lower price for those who buy early. When a batch sells out or ends, the next one opens.
      </p>
      {rows && (
        <BatchFields
          {...fields}
          label={`Batches of ${ticket || 'this ticket'}`}
          rows={rows}
          onChange={(edit) => onChange((now) => edit(now ?? firstRows()))}
        />
      )}
    </div>
  );
};
