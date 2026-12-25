import { useId } from 'react';
import type { HourCycle } from '@kataar/shared';
import { Switch } from '@/common/components/switch';
import { BatchFields } from '@/modules/shows/components/batch-fields';
import { type BatchRow, firstRows } from '@/modules/shows/helpers/batch-form';

interface Props {
  /** What buyers will call it. */
  ticket: string;
  /** As typed above, for the last batch. */
  lastPrice: string;
  /** Undefined: it sells at one price. */
  rows: BatchRow[] | undefined;
  errors: Record<string, string>;
  leaveField(field: string): void;
  /** Null: at one price again. */
  onChange(edit: (rows: BatchRow[] | undefined) => BatchRow[] | null): void;
  latest: string | null;
  hourCycle: HourCycle;
}

/** For one ticket: at one price, or in batches that cost more one after the other. */
export const TicketBatches = ({ ticket, rows, onChange, ...fields }: Props) => {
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
