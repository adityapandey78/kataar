'use client';
import { useRef, useState } from 'react';
import { MAX_ADDRESS, MAX_GATE_NAME, MAX_GATE_NOTE, MAX_GATES } from '@kataar/shared';
import { CheckChips } from '@/common/components/check-chips';
import { Field, TextArea } from '@/common/components/field';
import { Trash } from '@/common/components/icons';
import { MapsLink } from '@/common/components/maps-link';
import { Notice } from '@/common/components/notice';
import { NothingYet, Panel, Row, Rows } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { plural } from '@/common/helpers/format';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { PointField } from '@/modules/shows/components/point-field';
import { type Errors, isEmpty, only } from '@/modules/shows/helpers/event-form';
import {
  farGates,
  type GateForm,
  gateRemoved,
  newGate,
  placeErrors,
  type PlaceForm,
  placeFormOf,
} from '@/modules/shows/helpers/place-form';
import { placeSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';
import type { VenueWithMap } from '@/modules/shows/services/shows-api';

interface Props {
  venue: VenueWithMap;
  mayChange: boolean;
  onSave(form: PlaceForm): Promise<unknown>;
}

const TITLE = 'Getting there';

/** Where a venue is, and its gates. It can be changed at any time: no ticket is sold for a gate. */
export const PlacePanel = ({ venue, mayChange, onSave }: Props) => {
  // Null while nobody is changing it
  const [form, setForm] = useState<PlaceForm | null>(null);
  const opener = useInPlace(form !== null);

  if (form !== null) {
    return (
      <Change
        ref={opener.form}
        venue={venue}
        form={form}
        onChange={setForm}
        onSave={onSave}
        onStop={() => setForm(null)}
      />
    );
  }
  const { address, coordinates, gates } = venue;
  const nothing = !address && !coordinates && gates.length === 0;
  return (
    <Panel
      title={TITLE}
      aside={
        mayChange && (
          <ChangeButton
            ref={opener.opener}
            what="the address and the gates"
            onClick={() => setForm(placeFormOf(venue))}
          />
        )
      }
    >
      {nothing ? (
        <NothingYet title="No address yet">
          {mayChange && 'With one, buyers and their tickets lead straight to the door.'}
        </NothingYet>
      ) : (
        <Rows>
          <Row
            title={address ?? venue.name}
            detail={
              coordinates
                ? 'Its place on the map is set.'
                : 'Google Maps is asked for this name and address. Give it the place on the map to be exact.'
            }
            action={<MapsLink place={venue} of={venue.name} />}
          />
          {gates.map(({ id, name, note, coordinates: point, sectionIds }) => (
            <Row
              key={id}
              title={name}
              detail={[
                note,
                sectionIds.length > 0
                  ? `For ${plural(sectionIds.length, 'section')}`
                  : 'For everybody',
              ]
                .filter(Boolean)
                .join('. ')}
              action={point && <MapsLink place={{ ...venue, coordinates: point }} of={name} />}
            />
          ))}
        </Rows>
      )}
    </Panel>
  );
};

interface ChangeProps extends Omit<Props, 'mayChange'> {
  ref: React.Ref<HTMLFormElement>;
  form: PlaceForm;
  onChange(form: PlaceForm): void;
  onStop(): void;
}

const Change = ({ ref, venue, form, onChange, onSave, onStop }: ChangeProps) => {
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useAction();
  const add = useRef<HTMLButtonElement>(null);
  // While somebody types, half a number is not wrong yet
  const wrong = placeErrors(form);
  const errors = only(wrong, () => tried);
  const far = farGates(form);
  const changeGate = (key: number, part: Partial<GateForm>) =>
    onChange({
      ...form,
      gates: form.gates.map((gate) => (gate.key === key ? { ...gate, ...part } : gate)),
    });
  return (
    <Panel title={TITLE}>
      <form
        ref={ref}
        className="grid max-w-[42rem] gap-5 border-t border-line pt-4"
        onSubmit={async (submitted) => {
          submitted.preventDefault();
          setTried(true);
          if (!isEmpty(wrong)) {
            return;
          }
          if (await run(() => onSave(form), placeSaved(venue.name))) {
            onStop();
          }
        }}
      >
        <TextArea
          label="Address"
          rows={2}
          value={form.address}
          maxLength={MAX_ADDRESS}
          autoComplete="off"
          hint="With it people find the way, and Google can show your event."
          onChange={(event) => onChange({ ...form, address: event.target.value })}
        />
        <PointField
          label="Place on the map"
          of={venue.name}
          value={form.point}
          error={errors.point}
          hint="In Google Maps, press the place and hold, or right-click it. Copy the two numbers and paste them here."
          onChange={(point) => onChange({ ...form, point })}
        />
        {form.gates.length > 0 && (
          <ul className="grid gap-6">
            {form.gates.map((gate, index) => (
              <GateFields
                key={gate.key}
                gate={gate}
                number={index + 1}
                errors={errors}
                away={far[gate.key]}
                form={form}
                sections={venue.sections}
                onChange={(part) => changeGate(gate.key, part)}
                onSections={(gateOf) => onChange({ ...form, gateOf })}
                onRemove={() => {
                  // The button pressed goes away with its gate
                  add.current?.focus();
                  onChange(gateRemoved(form, gate.key));
                }}
              />
            ))}
          </ul>
        )}
        {form.gates.length < MAX_GATES && (
          <TextButton
            ref={add}
            className="justify-self-start"
            onClick={() => onChange({ ...form, gates: [...form.gates, newGate(form.gates)] })}
          >
            Add a gate
          </TextButton>
        )}
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel busy={busy} disabled={tried && !isEmpty(wrong)} onCancel={onStop} />
      </form>
    </Panel>
  );
};

interface GateProps {
  gate: GateForm;
  number: number;
  errors: Errors;
  /** How many kilometres from the venue, when that is too far. */
  away: number | undefined;
  form: PlaceForm;
  sections: VenueWithMap['sections'];
  onChange(part: Partial<GateForm>): void;
  onSections(gateOf: PlaceForm['gateOf']): void;
  onRemove(): void;
}

const GateFields = ({
  gate: { key, name, note, point },
  number,
  errors,
  away,
  form: { gates, gateOf },
  sections,
  onChange,
  onSections,
  onRemove,
}: GateProps) => {
  const called = name.trim() || `Gate ${number}`;
  const own = sections.filter(({ id }) => gateOf[id] === key).map(({ id }) => id);
  const nameOf = (id: string) => sections.find((section) => section.id === id)!.name;
  const elsewhere = (id: string) =>
    gates.find((other) => other.key !== key && other.key === gateOf[id])?.name.trim();
  /** A section enters by one gate, so choosing it here takes it from another. */
  const choose = (chosen: string[]) => {
    const others = Object.entries(gateOf).filter(([id, of]) => of !== key && !chosen.includes(id));
    onSections({
      ...Object.fromEntries(others),
      ...Object.fromEntries(chosen.map((id) => [id, key])),
    });
  };
  return (
    <li>
      <fieldset aria-label={called} className="grid gap-4 border-l-4 border-line pl-4 sm:pl-6">
        <div className="flex items-end gap-5">
          <div className="grow self-start">
            <Field
              label="Gate"
              value={name}
              placeholder={`Gate ${number}`}
              maxLength={MAX_GATE_NAME}
              autoComplete="off"
              hint="As it is written there."
              error={errors[`gate:${key}`]}
              onChange={(event) => onChange({ name: event.target.value })}
            />
          </div>
          <TextButton
            className="mt-8 self-start"
            aria-label={`Remove ${called}`}
            onClick={onRemove}
          >
            <Trash />
            Remove
          </TextButton>
        </div>
        <Field
          label="How to find it, optional"
          value={note}
          maxLength={MAX_GATE_NOTE}
          autoComplete="off"
          placeholder="Metro side, next to the ticket office"
          onChange={(event) => onChange({ note: event.target.value })}
        />
        <PointField
          label="Place on the map, optional"
          of={called}
          value={point}
          error={errors[`gatePoint:${key}`]}
          onChange={(typed) => onChange({ point: typed })}
        />
        {away !== undefined && (
          <Notice tone={NOTICE_TONE.CAREFUL} title="Is this right?">
            {called} is {plural(away, 'kilometre')} from the venue. The two numbers may be in the
            wrong order.
          </Notice>
        )}
        <CheckChips
          legend="Who enters here?"
          hint={
            own.length > 0
              ? 'Their tickets name this gate.'
              : 'Choose sections, and their tickets name this gate. Choose none, and it is open to everybody.'
          }
          options={sections.map(({ id }) => id)}
          chosen={own}
          name={nameOf}
          note={elsewhere}
          onChange={choose}
        />
      </fieldset>
    </li>
  );
};
