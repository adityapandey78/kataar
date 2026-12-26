'use client';
import { MAX_SECTION_NAME, SECTION_KIND, type SectionKind } from '@kataar/shared';
import { OptionCards } from '@/common/components/check-chips';
import { Field } from '@/common/components/field';
import { Trash } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { parseRowSizes, rowsText } from '@/modules/shows/helpers/venue-form';
import type { SectionFieldsProps } from '@/modules/shows/types/components';
import '@/modules/shows/venue-map.css';

const KINDS: { value: SectionKind; name: string }[] = [
  { value: SECTION_KIND.GENERAL_ADMISSION, name: 'Standing or free seating' },
  { value: SECTION_KIND.RESERVED, name: 'Numbered seats' },
];

export const SectionFields = ({
  section,
  number,
  errors,
  leaveField,
  onChange,
  onRemove,
}: SectionFieldsProps) => {
  const { key, kind } = section;
  const typedName = section.name.trim();
  const rowSizes = parseRowSizes(section);
  /** Section names repeat, so screen readers hear which one it is. */
  const fieldProps = (name: 'name' | 'places' | 'rows' | 'seats') => ({
    value: section[name],
    error: errors[`${name}:${key}`],
    autoComplete: 'off',
    onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
    onBlur: () => leaveField(`${name}:${key}`),
  });
  return (
    <li>
      <fieldset
        aria-label={typedName || `Section ${number}`}
        className="border-l-4 border-line pl-4 sm:pl-6"
      >
        <div className="flex items-end gap-5">
          <div className="grow self-start">
            <Field label="Section name" maxLength={MAX_SECTION_NAME} {...fieldProps('name')} />
          </div>
          {onRemove && (
            <TextButton
              className="mt-8 self-start"
              aria-label={`Remove ${typedName || `section ${number}`}`}
              onClick={onRemove}
            >
              <Trash />
              Remove
            </TextButton>
          )}
        </div>
        <fieldset className="mt-4" aria-label="Kind">
          <OptionCards
            className="sm:grid-cols-2"
            options={KINDS}
            value={kind}
            onChange={(chosenKind) => onChange({ kind: chosenKind })}
          />
        </fieldset>
        <div className="mt-4 grid items-start gap-4 sm:grid-cols-2">
          {kind === SECTION_KIND.GENERAL_ADMISSION ? (
            <Field label="Places" inputMode="numeric" {...fieldProps('places')} />
          ) : (
            <>
              <Field label="Rows" inputMode="numeric" {...fieldProps('rows')} />
              <Field
                label="Seats in each row"
                hint="Not all the same? Give each row its own, front row first: 10, 11, 12"
                {...fieldProps('seats')}
              />
            </>
          )}
        </div>
        {kind === SECTION_KIND.RESERVED && rowSizes && (
          <div className="mt-4">
            <SeatRows rowSizes={rowSizes} />
            <p className="figures mt-2 text-mute">{rowsText(rowSizes)}</p>
          </div>
        )}
      </fieldset>
    </li>
  );
};

const SeatRows = ({ rowSizes }: { rowSizes: number[] }) => {
  const widestRow = Math.max(...rowSizes);
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${widestRow} ${rowSizes.length}`}
      className="max-h-40"
      style={{ width: `min(100%, ${widestRow * 0.75}rem)` }}
      preserveAspectRatio="xMinYMin meet"
    >
      <path
        d={rowSizes
          .map((seats, row) => `M${(widestRow - seats) / 2} ${row + 0.5}h${seats}`)
          .join('')}
        className="seat-line"
      />
    </svg>
  );
};
