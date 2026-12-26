import { memo } from 'react';
import { type Placement, type Stage, STAGE_SHAPE } from '@kataar/shared';
import { toScreen } from '@/common/helpers/camera';
import { placeSection, pointInSection } from '@/common/helpers/seat-geometry';
import type { Camera, View } from '@/common/types/helpers';
import { drawRowsPath, getStageName, STAGE } from '@/modules/shows/helpers/venue-map';
import type { MapNamesProps, TurnHandleProps } from '@/modules/shows/types/components';
import type { DrawnSection } from '@/modules/shows/types/helpers';

const HANDLE_DISTANCE_PX = 34;
const LETTER_WIDTH_PX = 7.5;

export const StagePlate = ({ stage, isChosen }: { stage: Stage; isChosen: boolean }) => (
  <g data-part={STAGE} data-chosen={isChosen || undefined} className="stage">
    {stage.shape === STAGE_SHAPE.ELLIPSE ? (
      <ellipse
        className="plate"
        cx={stage.x}
        cy={stage.y}
        rx={stage.width / 2}
        ry={stage.depth / 2}
      />
    ) : (
      <rect
        className="plate"
        x={stage.x - stage.width / 2}
        y={stage.y - stage.depth / 2}
        width={stage.width}
        height={stage.depth}
        rx={Math.min(stage.width, stage.depth) * 0.08}
      />
    )}
  </g>
);

/** Drawn again only when it changed itself: a stadium has 50,000 seats, and one block is dragged at a time. */
export const SectionPlate = memo(
  ({
    section: { id, rows },
    placement,
    isChosen,
  }: {
    section: DrawnSection;
    placement: Placement;
    isChosen: boolean;
  }) => (
    <g data-part={id} data-chosen={isChosen || undefined}>
      <polygon
        className="plate"
        points={placeSection(id, rows, placement)
          .outline.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)
          .join(' ')}
      />
      <path
        className="seat-line"
        d={drawRowsPath(rows, placement.curveRadius)}
        transform={`translate(${placement.x} ${placement.y}) rotate(${placement.rotation})`}
      />
    </g>
  ),
);
SectionPlate.displayName = 'SectionPlate';

export const MapNames = ({
  sections,
  drawing: { stage, placements },
  chosenPart,
  camera,
  view,
}: MapNamesProps) => {
  const names = [
    ...sections.flatMap((section) => nameOnMap(section, placements[section.id])),
    ...(stage ? [{ id: STAGE, name: getStageName(stage), at: stage, width: stage.width }] : []),
  ];
  return names.map(({ id, name, at, width }) => {
    const { x, y } = toScreen(camera, view, at);
    const isFitting = name.length * LETTER_WIDTH_PX < width * camera.scale;
    return (
      (id === chosenPart || isFitting) && (
        <text key={id} x={x} y={y}>
          {name}
        </text>
      )
    );
  });
};

const nameOnMap = (section: DrawnSection, placement: Placement | undefined) => {
  if (!placement) {
    return [];
  }
  const { box, centre } = placeSection(section.id, section.rows, placement);
  return [{ id: section.id, name: section.name, at: centre, width: box.right - box.left }];
};

export const TurnHandle = ({ placement, camera, view, isTurning }: TurnHandleProps) => {
  const { from, to } = findHandle(placement, camera, view);
  return (
    <>
      <g data-turn>
        <line
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          stroke="var(--color-ink)"
          strokeWidth={2}
        />
        {/* Larger than it looks, for thumbs */}
        <circle cx={to.x} cy={to.y} r={22} fill="transparent" />
        <circle
          cx={to.x}
          cy={to.y}
          r={9}
          fill={isTurning ? 'var(--color-rani)' : 'var(--color-ink)'}
          stroke="var(--color-canvas)"
          strokeWidth={3}
        />
      </g>
      {isTurning && (
        <text x={to.x} y={to.y - 26}>
          {Math.round(placement.rotation)}°
        </text>
      )}
    </>
  );
};

const findHandle = ({ x, y, rotation }: Placement, camera: Camera, view: View) => {
  const distance = -HANDLE_DISTANCE_PX / camera.scale;
  return {
    from: toScreen(camera, view, { x, y }),
    to: toScreen(camera, view, pointInSection({ x, y, rotation }, 0, distance)),
  };
};
