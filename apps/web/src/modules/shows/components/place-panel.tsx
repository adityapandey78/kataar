'use client';
import { useRef, useState } from 'react';
import { MAX_ADDRESS, MAX_GATES } from '@kataar/shared';
import { TextArea } from '@/common/components/field';
import { MapsLink } from '@/common/components/maps-link';
import { NothingYet, Row, Rows } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { plural } from '@/common/helpers/format';
import { useAction } from '@/common/hooks/use-action';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { GateFields } from '@/modules/shows/components/gate-fields';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { PointField } from '@/modules/shows/components/point-field';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import {
  createGate,
  findDistantGates,
  removeGate,
  toPlaceForm,
  validatePlace,
} from '@/modules/shows/helpers/place-form';
import { placeSaved } from '@/modules/shows/helpers/venue-messages';
import type { OpenInlineForm, PlacePanelProps } from '@/modules/shows/types/components';
import type { GateForm } from '@/modules/shows/types/helpers';

export const PlacePanel = (props: PlacePanelProps) => {
  const { venue, mayChange } = props;
  const hasPlace = venue.address || venue.coordinates || venue.gates.length > 0;
  return (
    <EditablePanel
      title="Getting there"
      what="the address and the gates"
      mayChange={mayChange}
      renderForm={(inlineForm) => <ChangePlaceForm {...props} {...inlineForm} />}
    >
      {hasPlace ? (
        <PlaceRows venue={venue} />
      ) : (
        <NothingYet title="No address yet">
          {mayChange && 'With one, buyers and their tickets lead straight to the door.'}
        </NothingYet>
      )}
    </EditablePanel>
  );
};

const PlaceRows = ({ venue }: Pick<PlacePanelProps, 'venue'>) => (
  <Rows>
    <Row
      title={venue.address ?? venue.name}
      detail={
        venue.coordinates
          ? 'Its place on the map is set.'
          : 'Google Maps is asked for this name and address. Give it the place on the map to be exact.'
      }
      action={<MapsLink place={venue} placeLabel={venue.name} />}
    />
    {venue.gates.map(({ id, name, note, coordinates, sectionIds }) => {
      const whoEnters =
        sectionIds.length > 0 ? `For ${plural(sectionIds.length, 'section')}` : 'For everybody';
      return (
        <Row
          key={id}
          title={name}
          detail={note ? `${note}. ${whoEnters}` : whoEnters}
          action={coordinates && <MapsLink place={{ ...venue, coordinates }} placeLabel={name} />}
        />
      );
    })}
  </Rows>
);

const ChangePlaceForm = ({
  venue,
  onSave,
  formRef,
  closeForm,
}: PlacePanelProps & OpenInlineForm) => {
  const [form, setForm] = useState(() => toPlaceForm(venue));
  const [hasTriedToSave, setHasTriedToSave] = useState(false);
  const { busy, error, run } = useAction();
  const addGateButton = useRef<HTMLButtonElement>(null);
  const isValid = hasNoErrors(validatePlace(form));
  // While somebody types, half a number is not wrong yet
  const errors = hasTriedToSave ? validatePlace(form) : {};
  const kilometresAway = findDistantGates(form);

  const changeGate = (key: number, part: Partial<GateForm>) =>
    setForm({
      ...form,
      gates: form.gates.map((gate) => (gate.key === key ? { ...gate, ...part } : gate)),
    });
  const handleRemoveGate = (key: number) => {
    // The button pressed goes away with its gate
    addGateButton.current?.focus();
    setForm(removeGate(form, key));
  };
  const save = async () => {
    setHasTriedToSave(true);
    if (isValid && (await run(() => onSave(form), placeSaved(venue.name)))) {
      closeForm();
    }
  };
  return (
    <InlineForm
      formRef={formRef}
      className="grid max-w-[42rem] gap-5 border-t border-line pt-4"
      busy={busy}
      disabled={hasTriedToSave && !isValid}
      error={error}
      onSave={() => void save()}
      onCancel={closeForm}
    >
      <TextArea
        label="Address"
        rows={2}
        value={form.address}
        maxLength={MAX_ADDRESS}
        autoComplete="off"
        hint="With it people find the way, and Google can show your event."
        onChange={(event) => setForm({ ...form, address: event.target.value })}
      />
      <PointField
        label="Place on the map"
        placeName={venue.name}
        value={form.point}
        error={errors.point}
        hint="In Google Maps, press the place and hold, or right-click it. Copy the two numbers and paste them here."
        onChange={(point) => setForm({ ...form, point })}
      />
      {form.gates.length > 0 && (
        <ul className="grid gap-6">
          {form.gates.map((gate, index) => (
            <GateFields
              key={gate.key}
              gate={gate}
              number={index + 1}
              errors={errors}
              kilometresAway={kilometresAway[gate.key]}
              form={form}
              sections={venue.sections}
              onChange={(part) => changeGate(gate.key, part)}
              onSectionsChange={(gateBySection) => setForm({ ...form, gateBySection })}
              onRemove={() => handleRemoveGate(gate.key)}
            />
          ))}
        </ul>
      )}
      {form.gates.length < MAX_GATES && (
        <TextButton
          ref={addGateButton}
          className="justify-self-start"
          onClick={() => setForm({ ...form, gates: [...form.gates, createGate(form.gates)] })}
        >
          Add a gate
        </TextButton>
      )}
    </InlineForm>
  );
};
