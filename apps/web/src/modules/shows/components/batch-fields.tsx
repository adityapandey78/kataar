import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { BATCH_CHANGE } from '@kataar/shared';
import { Plus } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { BatchRowFields } from '@/modules/shows/components/batch-row-fields';
import { addBatchRow, canAddBatchRow } from '@/modules/shows/helpers/batch-form';
import { errorsWithPrefix } from '@/modules/shows/helpers/field-errors';
import type { BatchFieldsProps } from '@/modules/shows/types/components';
import type { BatchRow } from '@/modules/shows/types/helpers';

/** The last one sells the rest at the ticket's price. */
export const BatchFields = ({
  label,
  rows,
  lastPrice,
  errors,
  leaveField,
  onChange,
  latest,
  hourCycle,
  allowedChanges = [],
}: BatchFieldsProps) => {
  const listRef = useRef<HTMLOListElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const allowedChangeAt = (index: number) => allowedChanges[index] ?? BATCH_CHANGE.ALL;
  const isLastRowOpen = (allowedChanges.at(-1) ?? BATCH_CHANGE.ALL) === BATCH_CHANGE.ALL;
  // One batch before the last is the least: without it there is one price
  const canRemove = (index: number) =>
    rows.length > 2 && index < rows.length - 1 && allowedChangeAt(index) === BATCH_CHANGE.ALL;

  const changeRow = (key: number, part: Partial<BatchRow>) =>
    onChange((current) => current.map((row) => (row.key === key ? { ...row, ...part } : row)));
  const addRow = () => {
    // Drawn at once, so that the keyboard can go into the new row
    flushSync(() => onChange(addBatchRow));
    listRef.current
      ?.querySelector<HTMLInputElement>(':scope > li:nth-last-child(2) input')
      ?.focus();
  };
  const removeRow = (key: number) => {
    flushSync(() => onChange((current) => current.filter((row) => row.key !== key)));
    addButtonRef.current?.focus();
  };
  return (
    <div className="mt-4">
      <ol ref={listRef} aria-label={label} className="grid gap-3">
        {rows.map((row, index) =>
          allowedChangeAt(index) === BATCH_CHANGE.NOTHING ? null : (
            <li key={row.key} className="rounded-xl p-4 shadow-[0_0_0_1px_var(--color-line)]">
              <BatchRowFields
                row={row}
                previousRow={rows[index - 1]}
                isLast={index === rows.length - 1}
                allowedChange={allowedChangeAt(index)}
                lastPrice={lastPrice}
                errors={errorsWithPrefix(errors, `${row.key}.`)}
                latest={latest}
                hourCycle={hourCycle}
                onChange={(part) => changeRow(row.key, part)}
                leaveField={(field) => leaveField(`${row.key}.${field}`)}
                onRemove={canRemove(index) ? () => removeRow(row.key) : undefined}
              />
            </li>
          ),
        )}
      </ol>
      {canAddBatchRow(rows) && isLastRowOpen && (
        <TextButton ref={addButtonRef} className="mt-2" onClick={addRow}>
          <Plus />
          Add a batch
        </TextButton>
      )}
    </div>
  );
};
