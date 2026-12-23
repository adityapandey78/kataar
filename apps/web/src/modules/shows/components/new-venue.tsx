'use client';
import { useId, useRef } from 'react';
import { MAX_SECTION_NAME, MAX_VENUE_NAME, type SectionKind } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { Select } from '@/common/components/select';
import { TextButton } from '@/common/components/text-button';
import { formatCount } from '@/common/helpers/format';
import type { Errors } from '@/modules/shows/helpers/event-form';
import { cityOptions, gridInWords, gridOf, MAX_SECTIONS, newSection, type SectionForm, totalPlaces, type VenueForm } from '@/modules/shows/helpers/venue-form';

interface Props {
  form: VenueForm;
  errors: Errors;
  ownCities: (string | null)[];
  busy: boolean;
  error: string | null;
  onChange(form: VenueForm): void;
  leaveField(field: string): void;
  onSave(): void;
  /** Null while there is no other venue to choose. */
  onCancel: (() => void) | null;
}

export function NewVenue({ form, errors, ownCities, busy, error, onChange, leaveField, onSave, onCancel }: Props) {
  const add = useRef<HTMLButtonElement>(null);
  const total = totalPlaces(form);
  const changeSection = (key: number, part: Partial<SectionForm>) => onChange({ ...form, sections: form.sections.map((section) => (section.key === key ? { ...section, ...part } : section)) });
  return (
    <section aria-label="New venue" className="grid gap-5">
      <h3 className="text-2xl font-bold tracking-[-0.02em]">New venue</h3>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <Field label="Venue name" value={form.name} maxLength={MAX_VENUE_NAME} autoComplete="off" error={errors.name} onChange={(event) => onChange({ ...form, name: event.target.value })} onBlur={() => leaveField('name')} />
        <Select label="City" value={form.city} options={cityOptions(ownCities)} searchable allowOther placeholder="Choose a city" error={errors.city} onChange={(city) => onChange({ ...form, city })} />
      </div>
      <ul className="grid gap-5">
        {form.sections.map((section, index) => (
          <Section
            key={section.key}
            section={section}
            number={index + 1}
            errors={errors}
            leaveField={leaveField}
            onChange={(part) => changeSection(section.key, part)}
            onRemove={
              form.sections.length > 1
                ? () => {
                    // The button pressed goes away with its section
                    add.current?.focus();
                    onChange({ ...form, sections: form.sections.filter(({ key }) => key !== section.key) });
                  }
                : null
            }
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        {form.sections.length < MAX_SECTIONS ? (
          <TextButton ref={add} onClick={() => onChange({ ...form, sections: [...form.sections, newSection(Math.max(...form.sections.map(({ key }) => key)) + 1)] })}>Add a section</TextButton>
        ) : (
          <span className="text-mute">{MAX_SECTIONS} sections at most here.</span>
        )}
        <output className="figures text-lg font-bold">{formatCount(total)} places in all</output>
      </div>
      {errors.total && <p className="font-medium text-alert">{errors.total}</p>}
      <div className="border-t border-line pt-5">
        <p className="max-w-xl text-[0.9375rem] leading-snug text-mute">Buyers choose from a list of sections. Rows of different lengths and a drawn map need the Kataar API for now.</p>
        <p className="mt-3 max-w-xl leading-snug">Sections cannot be changed later, but you can add another venue.</p>
        {error && (
          <div className="mt-4">
            <Notice error>{error}</Notice>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button tone="quiet" busy={busy} onClick={onSave}>
            Save venue
          </Button>
          {onCancel && (
            <TextButton disabled={busy} onClick={onCancel}>
              Choose another instead
            </TextButton>
          )}
        </div>
      </div>
    </section>
  );
}

const KINDS: { value: SectionKind; name: string }[] = [
  { value: 'general_admission', name: 'Standing or free seating' },
  { value: 'reserved', name: 'Numbered seats' },
];

interface SectionProps {
  section: SectionForm;
  number: number;
  errors: Errors;
  leaveField(field: string): void;
  onChange(part: Partial<SectionForm>): void;
  onRemove: (() => void) | null;
}

function Section({ section, number, errors, leaveField, onChange, onRemove }: SectionProps) {
  const id = useId();
  const { key, kind } = section;
  const grid = gridOf(section);
  /** What every field of a section has in common. Section names repeat, so screen readers hear which one it is. */
  const field = (name: 'name' | 'places' | 'rows' | 'seats') => ({
    value: section[name],
    error: errors[`${name}:${key}`],
    autoComplete: 'off',
    onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
    onBlur: () => leaveField(`${name}:${key}`),
  });
  return (
    <li>
      <fieldset aria-label={section.name.trim() || `Section ${number}`} className="border-l-4 border-line pl-4 sm:pl-6">
        <div className="flex items-end gap-5">
          <div className="grow self-start">
            <Field label="Section name" maxLength={MAX_SECTION_NAME} {...field('name')} />
          </div>
          {onRemove && (
            <TextButton className="mt-8 self-start" aria-label={`Remove ${section.name.trim() || `section ${number}`}`} onClick={onRemove}>
              Remove
            </TextButton>
          )}
        </div>
        <fieldset className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Kind">
          {KINDS.map(({ value, name }) => (
            <label key={value} className="option-card">
              <input type="radio" name={`${id}-kind`} checked={kind === value} onChange={() => onChange({ kind: value })} />
              <span className="font-semibold">{name}</span>
            </label>
          ))}
        </fieldset>
        <div className="mt-4 grid items-start gap-4 sm:grid-cols-2">
          {kind === 'general_admission' ? (
            <Field label="Places" inputMode="numeric" {...field('places')} />
          ) : (
            <>
              <Field label="Rows" inputMode="numeric" {...field('rows')} />
              <Field label="Seats in each row" inputMode="numeric" {...field('seats')} />
            </>
          )}
        </div>
        {kind === 'reserved' && grid && (
          <div className="mt-4">
            <SeatRows {...grid} />
            <p className="figures mt-2 text-mute">{gridInWords(grid)}</p>
          </div>
        )}
      </fieldset>
    </li>
  );
}

/** A mark for every seat, so a wrong number of rows is seen before it is saved. */
function SeatRows({ rows, seats }: { rows: number; seats: number }) {
  const id = useId();
  return (
    <svg aria-hidden viewBox={`0 0 ${seats} ${rows}`} className="max-h-40" style={{ width: `min(100%, ${seats * 0.75}rem)` }} preserveAspectRatio="xMinYMin meet">
      <pattern id={id} width="1" height="1" patternUnits="userSpaceOnUse">
        <rect x="0.18" y="0.18" width="0.64" height="0.64" rx="0.16" fill="currentColor" />
      </pattern>
      <rect width={seats} height={rows} fill={`url(#${id})`} />
    </svg>
  );
}
