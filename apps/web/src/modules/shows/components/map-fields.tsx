'use client';
import { useId, useRef, useState } from 'react';
import {
  MAP_EDGE,
  MAX_STAGE_LABEL,
  type Placement,
  type Stage,
  STAGE_SHAPE,
  STAGE_SHAPES,
  type StageShape,
} from '@kataar/shared';
import { Select } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import { Trash } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import type { Point } from '@/common/types/helpers';
import { addStage } from '@/modules/shows/helpers/map-arrangement';
import {
  bendSection,
  changeStage,
  getBend,
  getMaxBend,
  getStageName,
  movePart,
  normalizeAngle,
  resizeSection,
  STAGE,
  turnSection,
} from '@/modules/shows/helpers/venue-map';
import type { MapFieldsProps, NumberFieldProps } from '@/modules/shows/types/components';
import type { DrawnSection } from '@/modules/shows/types/helpers';

const SHAPE_NAMES: Readonly<Record<StageShape, string>> = {
  [STAGE_SHAPE.RECTANGLE]: 'Rectangle',
  [STAGE_SHAPE.ELLIPSE]: 'Oval or circle',
};

/** Everything the map can do, without a pointer. */
export const MapFields = ({
  sections,
  drawing,
  chosenPart,
  onChoose,
  onChange,
}: MapFieldsProps) => {
  const { stage } = drawing;
  const chosenStage = chosenPart === STAGE ? stage : null;
  const chosenSection = sections.find(({ id }) => id === chosenPart);
  const placement = chosenSection && drawing.placements[chosenSection.id];
  const place = placement ?? chosenStage;
  const partOptions = [
    ...(stage ? [{ value: STAGE, label: getStageName(stage) }] : []),
    ...sections.map(({ id, name }) => ({ value: id, label: name })),
  ];
  const removeStage = () => {
    onChange({ ...drawing, stage: null }, 'no stage');
    onChoose(sections[0]!.id);
  };
  const addStageInFront = () => {
    onChange(addStage(drawing, sections), 'new stage');
    onChoose(STAGE);
  };
  return (
    <div className="grid gap-5">
      <Select label="Chosen part" value={chosenPart} options={partOptions} onChange={onChoose} />
      {placement && (
        <SectionFields
          section={chosenSection}
          placement={placement}
          drawing={drawing}
          onChange={onChange}
        />
      )}
      {chosenStage && <StageFields stage={chosenStage} drawing={drawing} onChange={onChange} />}
      <div className="grid grid-cols-2 gap-4">
        {place && (
          <PlaceFields
            place={place}
            drawing={drawing}
            chosenPart={chosenPart}
            onChange={onChange}
          />
        )}
      </div>
      <p className="text-[0.9375rem] leading-snug text-mute">
        All sizes count in seats: 10 is as wide as ten seats side by side.
      </p>
      {/* One place for both buttons, so that whoever adds a stage with the keyboard stays where they are */}
      {stage ? (
        chosenStage && (
          <TextButton className="justify-self-start" onClick={removeStage}>
            <Trash />
            Remove the stage
          </TextButton>
        )
      ) : (
        <TextButton className="justify-self-start" onClick={addStageInFront}>
          Add a stage
        </TextButton>
      )}
    </div>
  );
};

const PlaceFields = ({
  place,
  drawing,
  chosenPart,
  onChange,
}: { place: Point } & Pick<MapFieldsProps, 'drawing' | 'chosenPart' | 'onChange'>) => (
  <>
    <NumberField
      key={`${chosenPart} x`}
      label="Across"
      value={place.x}
      min={-MAP_EDGE}
      max={MAP_EDGE}
      step={0.5}
      onChange={(x) => onChange(movePart(drawing, chosenPart, { x }), `x ${chosenPart}`)}
    />
    <NumberField
      key={`${chosenPart} y`}
      label="Down"
      value={place.y}
      min={-MAP_EDGE}
      max={MAP_EDGE}
      step={0.5}
      onChange={(y) => onChange(movePart(drawing, chosenPart, { y }), `y ${chosenPart}`)}
    />
  </>
);

const SectionFields = ({
  section,
  placement,
  drawing,
  onChange,
}: { section: DrawnSection; placement: Placement } & Pick<
  MapFieldsProps,
  'drawing' | 'onChange'
>) => {
  const { id, rows } = section;
  const bend = getBend(section, placement);
  // From before the width is typed: on the way to 12 it is 1, which cannot be bent as far
  const bendBeforeTyping = useRef(bend);
  return (
    <>
      <Slider
        label="Turn"
        value={Math.round(normalizeAngle(placement.rotation))}
        min={-180}
        max={180}
        onChange={(angle) => onChange(turnSection(drawing, section, angle), `turn ${id}`)}
      />
      <Slider
        label="Bend"
        value={bend}
        min={0}
        max={getMaxBend(section, placement)}
        onChange={(angle) => onChange(bendSection(drawing, section, angle), `bend ${id}`)}
      />
      {rows.length === 0 && (
        <div className="grid grid-cols-2 gap-4">
          <NumberField
            key={`${id} width`}
            label="Width"
            value={placement.width ?? 1}
            min={1}
            max={MAP_EDGE}
            onFocus={() => (bendBeforeTyping.current = bend)}
            onChange={(width) =>
              onChange(
                resizeSection(drawing, section, { width }, bendBeforeTyping.current),
                `width ${id}`,
              )
            }
          />
          <NumberField
            key={`${id} depth`}
            label="Depth"
            value={placement.depth ?? 1}
            min={1}
            max={MAP_EDGE}
            onChange={(depth) =>
              onChange(resizeSection(drawing, section, { depth }, bend), `depth ${id}`)
            }
          />
        </div>
      )}
    </>
  );
};

const StageFields = ({
  stage,
  drawing,
  onChange,
}: { stage: Stage } & Pick<MapFieldsProps, 'drawing' | 'onChange'>) => {
  const change = (part: Partial<Stage>, what: string) =>
    onChange(changeStage(drawing, part), `stage ${what}`);
  return (
    <>
      <Field
        label="Name"
        hint="Such as Stage, Pitch or Screen."
        value={stage.label}
        maxLength={MAX_STAGE_LABEL}
        autoComplete="off"
        onChange={(event) => change({ label: event.target.value }, 'label')}
      />
      <Select
        label="Shape"
        value={stage.shape}
        options={STAGE_SHAPES.map((shape) => ({ value: shape, label: SHAPE_NAMES[shape] }))}
        onChange={(value) =>
          change({ shape: STAGE_SHAPES.find((shape) => shape === value) ?? stage.shape }, 'shape')
        }
      />
      <div className="grid grid-cols-2 gap-4">
        <NumberField
          label="Width"
          value={stage.width}
          min={1}
          max={MAP_EDGE}
          onChange={(width) => change({ width }, 'width')}
        />
        <NumberField
          label="Depth"
          value={stage.depth}
          min={1}
          max={MAP_EDGE}
          onChange={(depth) => change({ depth }, 'depth')}
        />
      </div>
    </>
  );
};

/** Follows the typing as soon as it is a number in range, and shows what counts once it is left. */
const NumberField = ({ label, value, min, max, step = 1, onFocus, onChange }: NumberFieldProps) => {
  const [typedText, setTypedText] = useState<string | null>(null);
  return (
    <Field
      label={label}
      type="number"
      // The iPhone's number pad has no minus
      inputMode={min < 0 ? undefined : 'decimal'}
      value={typedText ?? String(value)}
      min={min}
      max={max}
      step={step}
      onFocus={onFocus}
      onChange={({ target }) => {
        setTypedText(target.value);
        const number = target.valueAsNumber;
        if (number >= min && number <= max) {
          onChange(number);
        }
      }}
      onBlur={() => setTypedText(null)}
    />
  );
};

const Slider = ({
  label,
  value,
  min,
  max,
  onChange,
}: Omit<NumberFieldProps, 'step' | 'onFocus'>) => {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <output htmlFor={id} className="figures">
          {value}°
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="slider"
        min={min}
        max={max}
        value={value}
        onChange={({ target }) => onChange(target.valueAsNumber)}
      />
    </div>
  );
};
