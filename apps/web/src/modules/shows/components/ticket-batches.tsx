import { useId } from 'react';
import { Switch } from '@/common/components/switch';
import { BatchFields } from '@/modules/shows/components/batch-fields';
import { createFirstBatchRows } from '@/modules/shows/helpers/batch-form';
import type { TicketBatchesProps } from '@/modules/shows/types/components';

export const TicketBatches = ({ ticketName, rows, onChange, ...fields }: TicketBatchesProps) => {
  const noteId = useId();
  return (
    <div className="mt-3">
      <Switch
        on={rows !== undefined}
        describedBy={noteId}
        onChange={(on) => onChange(() => (on ? createFirstBatchRows() : null))}
      >
        Sell in batches
      </Switch>
      <p id={noteId} className="mt-1 max-w-xl text-[0.9375rem] leading-snug text-mute">
        A lower price for those who buy early. When a batch sells out or ends, the next one opens.
      </p>
      {rows && (
        <BatchFields
          {...fields}
          label={`Batches of ${ticketName || 'this ticket'}`}
          rows={rows}
          onChange={(edit) => onChange((current) => edit(current ?? createFirstBatchRows()))}
        />
      )}
    </div>
  );
};
