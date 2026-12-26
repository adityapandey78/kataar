'use client';
import { useRef } from 'react';
import { MAX_ADDRESS, MAX_VENUE_NAME } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Select } from '@/common/components/controls';
import { Field, TextArea } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { formatCount } from '@/common/helpers/format';
import { SectionFields } from '@/modules/shows/components/section-fields';
import { sectionRemoved } from '@/modules/shows/helpers/form-undo-messages';
import {
  countVenuePlaces,
  createCityOptions,
  createSection,
  MAX_FORM_SECTIONS,
  nextSectionKey,
  restoreSection,
} from '@/modules/shows/helpers/venue-form';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';
import type { NewVenueProps } from '@/modules/shows/types/components';
import type { SectionForm } from '@/modules/shows/types/helpers';

export const NewVenue = (props: NewVenueProps) => {
  const { form, errors, ownCities, onChange, leaveField } = props;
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
          options={createCityOptions(ownCities)}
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
      <SectionList {...props} />
      {errors.total && <p className="font-medium text-alert">{errors.total}</p>}
      <SaveVenue {...props} />
    </section>
  );
};

const SectionList = ({ form, errors, busy, onChange, leaveField }: NewVenueProps) => {
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const offerUndo = useUndoOffer(busy);
  const { sections } = form;

  const addSection = () =>
    onChange({ ...form, sections: [...sections, createSection(nextSectionKey(sections))] });
  const changeSection = (key: number, part: Partial<SectionForm>) =>
    onChange({
      ...form,
      sections: sections.map((section) =>
        section.key === key ? { ...section, ...part } : section,
      ),
    });
  const removeSection = (section: SectionForm, index: number) => {
    // The button pressed goes away with its section
    addButtonRef.current?.focus();
    onChange({ ...form, sections: sections.filter(({ key }) => key !== section.key) });
    offerUndo(
      sectionRemoved(section.name, index + 1, () =>
        onChange((current) => restoreSection(current, section, index)),
      ),
    );
  };
  return (
    <>
      <ul className="grid gap-5">
        {sections.map((section, index) => (
          <SectionFields
            key={section.key}
            section={section}
            number={index + 1}
            errors={errors}
            leaveField={leaveField}
            onChange={(part) => changeSection(section.key, part)}
            onRemove={sections.length > 1 ? () => removeSection(section, index) : null}
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        {sections.length < MAX_FORM_SECTIONS ? (
          <TextButton ref={addButtonRef} onClick={addSection}>
            Add a section
          </TextButton>
        ) : (
          <span className="text-mute">{MAX_FORM_SECTIONS} sections at most here.</span>
        )}
        <output className="figures text-lg font-bold">
          {formatCount(countVenuePlaces(form))} places in all
        </output>
      </div>
    </>
  );
};

const SaveVenue = ({
  busy,
  error,
  onSave,
  onCancel,
}: Pick<NewVenueProps, 'busy' | 'error' | 'onSave' | 'onCancel'>) => (
  <div className="border-t border-line pt-5">
    <p className="max-w-xl text-[0.9375rem] leading-snug text-mute">
      Buyers choose from a list of sections. To show them a map as well, draw it afterwards under
      Events, Venues.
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
);
