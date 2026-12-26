import { MAX_GATE_NAME, MAX_GATE_NOTE } from '@kataar/shared';
import { CheckChips } from '@/common/components/check-chips';
import { Field } from '@/common/components/field';
import { Trash } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { plural } from '@/common/helpers/format';
import { PointField } from '@/modules/shows/components/point-field';
import type { GateFieldsProps } from '@/modules/shows/types/components';

export const GateFields = ({
  gate: { key, name, note, point },
  number,
  errors,
  kilometresAway,
  form: { gates, gateBySection },
  sections,
  onChange,
  onSectionsChange,
  onRemove,
}: GateFieldsProps) => {
  const gateName = name.trim() || `Gate ${number}`;
  return (
    <li>
      <fieldset aria-label={gateName} className="grid gap-4 border-l-4 border-line pl-4 sm:pl-6">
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
            aria-label={`Remove ${gateName}`}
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
          placeName={gateName}
          value={point}
          error={errors[`gatePoint:${key}`]}
          onChange={(typed) => onChange({ point: typed })}
        />
        {kilometresAway !== undefined && (
          <Notice tone={NOTICE_TONE.CAREFUL} title="Is this right?">
            {gateName} is {plural(kilometresAway, 'kilometre')} from the venue. The two numbers may
            be in the wrong order.
          </Notice>
        )}
        <GateSections
          gateKey={key}
          gates={gates}
          gateBySection={gateBySection}
          sections={sections}
          onChange={onSectionsChange}
        />
      </fieldset>
    </li>
  );
};

/** A section enters by one gate, so choosing it here takes it from another. */
const GateSections = ({
  gateKey,
  gates,
  gateBySection,
  sections,
  onChange,
}: Pick<GateFieldsProps['form'], 'gates' | 'gateBySection'> &
  Pick<GateFieldsProps, 'sections'> & {
    gateKey: number;
    onChange: GateFieldsProps['onSectionsChange'];
  }) => {
  const chosen = sections.filter(({ id }) => gateBySection[id] === gateKey).map(({ id }) => id);
  const sectionName = (id: string) => sections.find((section) => section.id === id)!.name;
  const otherGateOf = (id: string) =>
    gates.find(({ key }) => key !== gateKey && key === gateBySection[id])?.name.trim();
  const chooseSections = (sectionIds: string[]) => {
    const others = Object.entries(gateBySection).filter(
      ([id, key]) => key !== gateKey && !sectionIds.includes(id),
    );
    onChange({
      ...Object.fromEntries(others),
      ...Object.fromEntries(sectionIds.map((id) => [id, gateKey])),
    });
  };
  return (
    <CheckChips
      legend="Who enters here?"
      hint={
        chosen.length > 0
          ? 'Their tickets name this gate.'
          : 'Choose sections, and their tickets name this gate. Choose none, and it is open to everybody.'
      }
      options={sections.map(({ id }) => id)}
      chosen={chosen}
      name={sectionName}
      note={otherGateOf}
      onChange={chooseSections}
    />
  );
};
