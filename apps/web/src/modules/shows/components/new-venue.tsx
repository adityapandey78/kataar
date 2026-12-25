'use client';
import { type Dispatch, type SetStateAction, useId, useRef } from 'react';
import {
  MAX_ADDRESS,
  MAX_SECTION_NAME,
  MAX_VENUE_NAME,
  SECTION_KIND,
  type SectionKind,
} from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Select } from '@/common/components/controls';
import { Field, TextArea } from '@/common/components/field';
import { Trash } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { formatCount } from '@/common/helpers/format';
import type { Errors } from '@/modules/shows/helpers/event-form';
import { sectionRemoved } from '@/modules/shows/helpers/says';
import {
  cityOptions,
  MAX_FORM_SECTIONS,
  newSection,
  nextKey,
  putSectionBack,
  rowSizes,
  rowsInWords,
  type SectionForm,
  totalPlaces,
  type VenueForm,
} from '@/modules/shows/helpers/venue-form';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';
import '@/modules/shows/venue-map.css';

interface Props {
  form: VenueForm;
  errors: Errors;
  ownCities: (string | null)[];
  busy: boolean;
  error: string | null;
  /** Also from what it is by then: Undo comes after more has been typed. */
  onChange: Dispatch<SetStateAction<VenueForm>>;
  leaveField(field: string): void;
  onSave(): void;
  /** Null while there is no other venue to choose. */
  onCancel: (() => void) | null;
}

export const NewVenue = ({
  form,
  errors,
  ownCities,
  busy,
  error,
  onChange,
  leaveField,
  onSave,
  onCancel,
}: Props) => {
  const add = useRef<HTMLButtonElement>(null);
  const offerUndo = useUndoOffer(busy);
  const total = totalPlaces(form);
  const changeSection = (key: number, part: Partial<SectionForm>) =>
    onChange({
      ...form,
      sections: form.sections.map((section) =>
        section.key === key ? { ...section, ...part } : section,
      ),
    });
  return (
    <section aria-label="New venue" className="grid gap-5">
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <Field
          label="Venue name"
          value={form.name}
          maxLength={MAX_VENUE_NAME}
          autoComplete="off"
          error={errors.name}
          onChange={(event) => onChange({ ...form, name: event.target.value })}
          onBlur={() => leaveField('name')}
        />
        <Select
          label="City"
          value={form.city}
          options={cityOptions(ownCities)}
          searchable
          allowOther
          placeholder="Choose a city"
          error={errors.city}
          onChange={(city) => onChange({ ...form, city })}
        />
      </div>
      <TextArea
        label="Address, optional"
        rows={2}
        value={form.address}
        maxLength={MAX_ADDRESS}
        autoComplete="off"
        hint="With it people find the way, and Google can show your event."
        onChange={(event) => onChange({ ...form, address: event.target.value })}
      />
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
                    onChange({
                      ...form,
                      sections: form.sections.filter(({ key }) => key !== section.key),
                    });
                    offerUndo(
                      sectionRemoved(section.name, index + 1, () =>
                        onChange((now) => putSectionBack(now, section, index)),
                      ),
                    );
                  }
                : null
            }
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        {form.sections.length < MAX_FORM_SECTIONS ? (
          <TextButton
            ref={add}
            onClick={() =>
              onChange({
                ...form,
                sections: [...form.sections, newSection(nextKey(form.sections))],
              })
            }
          >
            Add a section
          </TextButton>
        ) : (
          <span className="text-mute">{MAX_FORM_SECTIONS} sections at most here.</span>
        )}
        <output className="figures text-lg font-bold">{formatCount(total)} places in all</output>
      </div>
      {errors.total && <p className="font-medium text-alert">{errors.total}</p>}
      <div className="border-t border-line pt-5">
        <p className="max-w-xl text-[0.9375rem] leading-snug text-mute">
          Buyers choose from a list of sections. To show them a map as well, draw it afterwards
          under Events, Venues.
        </p>
        <p className="mt-3 max-w-xl leading-snug">
          Sections and seats cannot be changed later, but you can add another venue.
        </p>
        {error && (
          <div className="mt-4">
            <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button tone={BUTTON_TONE.QUIET} busy={busy} onClick={onSave}>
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
};

const KINDS: { value: SectionKind; name: string }[] = [
  { value: SECTION_KIND.GENERAL_ADMISSION, name: 'Standing or free seating' },
  { value: SECTION_KIND.RESERVED, name: 'Numbered seats' },
];

interface SectionProps {
  section: SectionForm;
  number: number;
  errors: Errors;
  leaveField(field: string): void;
  onChange(part: Partial<SectionForm>): void;
  onRemove: (() => void) | null;
}

const Section = ({ section, number, errors, leaveField, onChange, onRemove }: SectionProps) => {
  const id = useId();
  const { key, kind } = section;
  const sizes = rowSizes(section);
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
      <fieldset
        aria-label={section.name.trim() || `Section ${number}`}
        className="border-l-4 border-line pl-4 sm:pl-6"
      >
        <div className="flex items-end gap-5">
          <div className="grow self-start">
            <Field label="Section name" maxLength={MAX_SECTION_NAME} {...field('name')} />
          </div>
          {onRemove && (
            <TextButton
              className="mt-8 self-start"
              aria-label={`Remove ${section.name.trim() || `section ${number}`}`}
              onClick={onRemove}
            >
              <Trash />
              Remove
            </TextButton>
          )}
        </div>
        <fieldset className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Kind">
          {KINDS.map(({ value, name }) => (
            <label key={value} className="option-card">
              <input
                type="radio"
                name={`${id}-kind`}
                checked={kind === value}
                onChange={() => onChange({ kind: value })}
              />
              <span className="font-semibold">{name}</span>
            </label>
          ))}
        </fieldset>
        <div className="mt-4 grid items-start gap-4 sm:grid-cols-2">
          {kind === SECTION_KIND.GENERAL_ADMISSION ? (
            <Field label="Places" inputMode="numeric" {...field('places')} />
          ) : (
            <>
              <Field label="Rows" inputMode="numeric" {...field('rows')} />
              <Field
                label="Seats in each row"
                hint="Not all the same? Give each row its own, front row first: 10, 11, 12"
                {...field('seats')}
              />
            </>
          )}
        </div>
        {kind === SECTION_KIND.RESERVED && sizes && (
          <div className="mt-4">
            <SeatRows sizes={sizes} />
            <p className="figures mt-2 text-mute">{rowsInWords(sizes)}</p>
          </div>
        )}
      </fieldset>
    </li>
  );
};

/** A mark for every seat, so a wrong number of rows is seen before it is saved. */
const SeatRows = ({ sizes }: { sizes: number[] }) => {
  const widest = Math.max(...sizes);
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${widest} ${sizes.length}`}
      className="max-h-40"
      style={{ width: `min(100%, ${widest * 0.75}rem)` }}
      preserveAspectRatio="xMinYMin meet"
    >
      <path
        d={sizes.map((seats, row) => `M${(widest - seats) / 2} ${row + 0.5}h${seats}`).join('')}
        className="seat-line"
      />
    </svg>
  );
};
