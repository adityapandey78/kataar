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
import {
  bendOf,
  bent,
  changedStage,
  type DrawnSection,
  type MapDrawing,
  maxBend,
  moved,
  resized,
  STAGE,
  stageName,
  turned,
  upright,
  withStage,
} from '@/modules/shows/helpers/venue-map';

const SHAPES: Readonly<Record<StageShape, string>> = {
  [STAGE_SHAPE.RECTANGLE]: 'Rectangle',
  [STAGE_SHAPE.ELLIPSE]: 'Oval or circle',
};

interface Props {
  sections: DrawnSection[];
  drawing: MapDrawing;
  chosen: string;
  onChoose(part: string): void;
  onChange(drawing: MapDrawing, what: string): void;
}

/** Everything the map can do, as fields: exact, and without a pointer. */
export const MapFields = ({ sections, drawing, chosen, onChoose, onChange }: Props) => {
  const section = sections.find(({ id }) => id === chosen);
  const placement = section && drawing.placements[section.id];
  const { stage } = drawing;
  const parts = [
    ...(stage ? [{ value: STAGE, label: stageName(stage) }] : []),
    ...sections.map(({ id, name }) => ({ value: id, label: name })),
  ];
  const place = (at: { x: number; y: number }) => (
    <>
      <NumberField
        key={`${chosen} x`}
        label="Across"
        value={at.x}
        min={-MAP_EDGE}
        max={MAP_EDGE}
        step={0.5}
        onChange={(x) => onChange(moved(drawing, chosen, { x }), `x ${chosen}`)}
      />
      <NumberField
        key={`${chosen} y`}
        label="Down"
        value={at.y}
        min={-MAP_EDGE}
        max={MAP_EDGE}
        step={0.5}
        onChange={(y) => onChange(moved(drawing, chosen, { y }), `y ${chosen}`)}
      />
    </>
  );
  return (
    <div className="grid gap-5">
      <Select label="Chosen part" value={chosen} options={parts} onChange={onChoose} />
      {section && placement && <SectionFields {...{ section, placement, drawing, onChange }} />}
      {chosen === STAGE && stage && <StageFields {...{ stage, drawing, onChange }} />}
      <div className="grid grid-cols-2 gap-4">
        {placement && place(placement)}
        {chosen === STAGE && stage && place(stage)}
      </div>
      <p className="text-[0.9375rem] leading-snug text-mute">
        All sizes count in seats: 10 is as wide as ten seats side by side.
      </p>
      {stage ? (
        chosen === STAGE && (
          <TextButton
            className="justify-self-start"
            onClick={() => {
              onChange({ ...drawing, stage: null }, 'no stage');
              onChoose(sections[0]!.id);
            }}
          >
            <Trash />
            Remove the stage
          </TextButton>
        )
      ) : (
        <TextButton
          className="justify-self-start"
          onClick={() => {
            onChange(withStage(drawing, sections), 'new stage');
            onChoose(STAGE);
          }}
        >
          Add a stage
        </TextButton>
      )}
    </div>
  );
};

const SectionFields = ({
  section,
  placement,
  drawing,
  onChange,
}: { section: DrawnSection; placement: Placement } & Pick<Props, 'drawing' | 'onChange'>) => {
  const { id, rows } = section;
  const bend = bendOf(section, placement);
  /** From before the width is typed: on the way to 12 it is 1, which cannot be bent as far. */
  const bendBefore = useRef(bend);
  return (
    <>
      <Slider
        label="Turn"
        value={Math.round(upright(placement.rotation))}
        min={-180}
        max={180}
        onChange={(angle) => onChange(turned(drawing, section, angle), `turn ${id}`)}
      />
      <Slider
        label="Bend"
        value={bend}
        min={0}
        max={maxBend(section, placement)}
        onChange={(angle) => onChange(bent(drawing, section, angle), `bend ${id}`)}
      />
      {rows.length === 0 && (
        <div className="grid grid-cols-2 gap-4">
          <NumberField
            key={`${id} width`}
            label="Width"
            value={placement.width ?? 1}
            min={1}
            max={MAP_EDGE}
            onFocus={() => (bendBefore.current = bend)}
            onChange={(width) =>
              onChange(resized(drawing, section, { width }, bendBefore.current), `width ${id}`)
            }
          />
          <NumberField
            key={`${id} depth`}
            label="Depth"
            value={placement.depth ?? 1}
            min={1}
            max={MAP_EDGE}
            onChange={(depth) =>
              onChange(resized(drawing, section, { depth }, bend), `depth ${id}`)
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
}: { stage: Stage } & Pick<Props, 'drawing' | 'onChange'>) => {
  const set = (part: Partial<Stage>, what: string) =>
    onChange(changedStage(drawing, part), `stage ${what}`);
  return (
    <>
      <Field
        label="Name"
        hint="Such as Stage, Pitch or Screen."
        value={stage.label}
        maxLength={MAX_STAGE_LABEL}
        autoComplete="off"
        onChange={(event) => set({ label: event.target.value }, 'label')}
      />
      <Select
        label="Shape"
        value={stage.shape}
        options={STAGE_SHAPES.map((shape) => ({ value: shape, label: SHAPES[shape] }))}
        onChange={(value) =>
          set({ shape: STAGE_SHAPES.find((shape) => shape === value) ?? stage.shape }, 'shape')
        }
      />
      <div className="grid grid-cols-2 gap-4">
        <NumberField
          label="Width"
          value={stage.width}
          min={1}
          max={MAP_EDGE}
          onChange={(width) => set({ width }, 'width')}
        />
        <NumberField
          label="Depth"
          value={stage.depth}
          min={1}
          max={MAP_EDGE}
          onChange={(depth) => set({ depth }, 'depth')}
        />
      </div>
    </>
  );
};

interface NumberProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onFocus?(): void;
  onChange(value: number): void;
}

/** Follows the typing as soon as it is a number in range, and shows what counts once it is left. */
const NumberField = ({ label, value, min, max, step = 1, onFocus, onChange }: NumberProps) => {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <Field
      label={label}
      type="number"
      // The iPhone's number pad has no minus
      inputMode={min < 0 ? undefined : 'decimal'}
      value={typed ?? String(value)}
      {...{ min, max, step, onFocus }}
      onChange={({ target }) => {
        setTyped(target.value);
        const number = target.valueAsNumber;
        if (number >= min && number <= max) {
          onChange(number);
        }
      }}
      onBlur={() => setTyped(null)}
    />
  );
};

const Slider = ({ label, value, min, max, onChange }: Omit<NumberProps, 'step' | 'onFocus'>) => {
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
        {...{ min, max, value }}
        onChange={({ target }) => onChange(target.valueAsNumber)}
      />
    </div>
  );
};
