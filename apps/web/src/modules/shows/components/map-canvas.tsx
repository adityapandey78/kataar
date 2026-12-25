'use client';
import { type KeyboardEvent, memo, type PointerEvent, useEffect, useRef, useState } from 'react';
import { type Placement, STAGE_SHAPE } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Minus, Plus } from '@/common/components/icons';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { type Camera, fit, keepInside, toMap, toScreen, type View } from '@/common/helpers/camera';
import {
  type Box,
  centreOf,
  placeSection,
  type Point,
  pointIn,
} from '@/common/helpers/seat-geometry';
import { MAP_GESTURE } from '@/modules/shows/constants/form';
import {
  boxOf,
  type DrawnSection,
  type MapDrawing,
  moved,
  rowsPath,
  STAGE,
  stageName,
  turned,
  turnToward,
} from '@/modules/shows/helpers/venue-map';
import '@/modules/shows/venue-map.css';

/** The map's frame, which stands there before the map does. */
export const MAP_BOX =
  'relative aspect-square overflow-hidden rounded-xl bg-[#0d0b0f] shadow-[inset_0_0_0_1px_var(--color-line)] lg:aspect-auto lg:h-[min(72svh,44rem)]';

const MARGIN = 28;
/** Room to move things before the map has to be drawn smaller. */
const AIR = 0.12;
/** Something was far out and is not any more. */
const TOO_WIDE = 2.5;
const BUTTON_ZOOM = 1.8;
/** A pointer that moved less than this many pixels pressed, and did not drag. */
const STILL = 4;
/** From the front row to the handle that turns a section, in pixels. */
const HANDLE_AWAY = 34;
/** About how wide a letter of a name is, in pixels. */
const LETTER = 7.5;
/** How far an arrow key moves with Shift, in seats. */
const FAR = 5;

const ARROWS: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export interface Editing {
  chosen: string | null;
  onChoose(part: string): void;
  onDrag(drawing: MapDrawing | null): void;
  onChange(drawing: MapDrawing, what: string): void;
}
interface Props {
  sections: DrawnSection[];
  drawing: MapDrawing;
  /** Without what is being dragged, so that the map stands still under it. */
  settled: MapDrawing;
  /** Null: only to look at. */
  editing: Editing | null;
}
type Gesture = { from: Point; moved: boolean } & (
  | { kind: typeof MAP_GESTURE.MOVE; part: string; offset: Point }
  | { kind: typeof MAP_GESTURE.TURN; section: DrawnSection; middle: Point }
  | { kind: typeof MAP_GESTURE.LOOK; camera: Camera }
);

/** The venue from above. What is done here with a pointer can also be done with the fields beside it. */
export const MapCanvas = ({ sections, drawing, settled, editing }: Props) => {
  const host = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [closeUp, setCloseUp] = useState<Camera | null>(null);
  const [turning, setTurning] = useState(false);

  // Follows what is drawn only when it has to: the map would jump each time something is let go
  const box = boxOf(settled, sections);
  const [frame, setFrame] = useState(() => withAir(box));
  if (!isWithin(box, frame) || sizeOf(frame) > sizeOf(box) * TOO_WIDE) {
    setFrame(withAir(box));
  }

  useEffect(() => {
    const element = host.current!;
    const watcher = new ResizeObserver(() =>
      setView({ width: element.clientWidth, height: element.clientHeight }),
    );
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  const chosen = editing?.chosen ?? null;
  const chosenSection = sections.find(({ id }) => id === chosen);
  const chosenPlacement = chosenSection && drawing.placements[chosenSection.id];
  const middleOfChosen = chosenPlacement
    ? centreOf(chosenSection.rows, chosenPlacement)
    : drawing.stage;

  const whole = view && fit(frame, view, MARGIN);
  const camera = whole && (closeUp ? keepInside(closeUp, whole, frame) : whole);
  const zoomBy = (factor: number) => {
    if (!camera || !whole) {
      return;
    }
    const next = keepInside(
      {
        ...camera,
        ...(factor > 1 && middleOfChosen && { x: middleOfChosen.x, y: middleOfChosen.y }),
        scale: camera.scale * factor,
      },
      whole,
      frame,
    );
    setCloseUp(next.scale > whole.scale * 1.02 ? next : null);
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      !camera ||
      !view ||
      !(event.target instanceof Element)
    ) {
      return;
    }
    const from = pointOf(event);
    const at = toMap(camera, view, from);
    const part = editing && event.target.closest<SVGElement>('[data-part]')?.dataset.part;
    if (editing && chosenSection && chosenPlacement && event.target.closest('[data-turn]')) {
      gesture.current = {
        kind: MAP_GESTURE.TURN,
        section: chosenSection,
        middle: centreOf(chosenSection.rows, chosenPlacement),
        from,
        moved: false,
      };
      setTurning(true);
    } else if (part) {
      const placed = part === STAGE ? settled.stage : settled.placements[part];
      if (!placed) {
        return;
      }
      editing.onChoose(part);
      gesture.current = {
        kind: MAP_GESTURE.MOVE,
        part,
        offset: { x: placed.x - at.x, y: placed.y - at.y },
        from,
        moved: false,
      };
    } else if (closeUp) {
      gesture.current = { kind: MAP_GESTURE.LOOK, camera, from, moved: false };
    } else {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const drawn = (now: Gesture, at: Point): MapDrawing | null => {
    switch (now.kind) {
      case MAP_GESTURE.MOVE:
        return moved(settled, now.part, { x: at.x + now.offset.x, y: at.y + now.offset.y });
      case MAP_GESTURE.TURN:
        return turned(settled, now.section, turnToward(now.middle, at));
      case MAP_GESTURE.LOOK:
        return null;
    }
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const now = gesture.current;
    if (!now || !event.isPrimary || !camera || !view) {
      return;
    }
    const at = pointOf(event);
    if (!now.moved && Math.hypot(at.x - now.from.x, at.y - now.from.y) < STILL) {
      return;
    }
    now.moved = true;
    if (now.kind === MAP_GESTURE.LOOK) {
      return setCloseUp({
        ...now.camera,
        x: now.camera.x - (at.x - now.from.x) / camera.scale,
        y: now.camera.y - (at.y - now.from.y) / camera.scale,
      });
    }
    editing?.onDrag(drawn(now, toMap(camera, view, at)));
  };

  const finish = (event: PointerEvent<SVGSVGElement>, keep: boolean) => {
    const now = gesture.current;
    if (!now || !event.isPrimary) {
      return;
    }
    gesture.current = null;
    setTurning(false);
    const next =
      now.moved && camera && view ? drawn(now, toMap(camera, view, pointOf(event))) : null;
    // A step of its own for each time something is dragged
    if (next && keep) {
      editing?.onChange(next, `drag ${event.timeStamp}`);
    } else {
      editing?.onDrag(null);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const way = ARROWS[event.key];
    const placed = chosen === STAGE ? drawing.stage : chosenPlacement;
    if (!way || !editing || !chosen || !placed || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    event.preventDefault();
    const far = event.shiftKey ? FAR : 0.5;
    editing.onChange(
      moved(
        drawing,
        chosen,
        way.x === 0 ? { y: placed.y + way.y * far } : { x: placed.x + way.x * far },
      ),
      `move ${chosen}`,
    );
  };

  const { stage } = drawing;
  const handle = view && camera && chosenPlacement && handleOf(chosenPlacement, camera, view);
  const inLine =
    stage &&
    chosen !== STAGE &&
    drawing !== settled &&
    middleOfChosen &&
    Math.abs(middleOfChosen.x - stage.x) < 0.01;
  const names = [
    ...sections.flatMap((section) => nameOf(section, drawing.placements[section.id])),
    ...(stage ? [{ id: STAGE, name: stageName(stage), at: stage, width: stage.width }] : []),
  ];
  return (
    <div ref={host} className={MAP_BOX}>
      {view && camera && (
        // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- its role depends on whether it can be edited
        <svg
          width={view.width}
          height={view.height}
          role={editing ? 'application' : 'img'}
          aria-label={editing ? 'Map. The arrow keys move the chosen part.' : 'Map of the venue'}
          tabIndex={editing ? 0 : undefined}
          data-editable={editing ? true : undefined}
          data-close={closeUp ? true : undefined}
          className="map-canvas absolute inset-0 rounded-xl"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => finish(event, true)}
          onPointerCancel={(event) => finish(event, false)}
          onKeyDown={onKeyDown}
        >
          <g
            transform={`translate(${view.width / 2 - camera.x * camera.scale} ${view.height / 2 - camera.y * camera.scale}) scale(${camera.scale})`}
          >
            {stage && (
              <g data-part={STAGE} data-chosen={chosen === STAGE || undefined} className="stage">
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
            )}
            {sections.map((section) => {
              const placement = drawing.placements[section.id];
              return (
                placement && (
                  <SectionPlate
                    key={section.id}
                    section={section}
                    placement={placement}
                    chosen={section.id === chosen}
                  />
                )
              );
            })}
            {inLine && (
              <line
                x1={stage.x}
                x2={stage.x}
                y1={frame.top}
                y2={frame.bottom}
                stroke="var(--color-rani)"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
          {names.map(({ id, name, at, width }) => {
            const { x, y } = toScreen(camera, view, at);
            return (
              (id === chosen || name.length * LETTER < width * camera.scale) && (
                <text key={id} x={x} y={y}>
                  {name}
                </text>
              )
            );
          })}
          {handle && (
            <g data-turn>
              <line
                x1={handle.from.x}
                y1={handle.from.y}
                x2={handle.to.x}
                y2={handle.to.y}
                stroke="var(--color-ink)"
                strokeWidth={2}
              />
              {/* Larger than it looks, for thumbs */}
              <circle cx={handle.to.x} cy={handle.to.y} r={22} fill="transparent" />
              <circle
                cx={handle.to.x}
                cy={handle.to.y}
                r={9}
                fill={turning ? 'var(--color-rani)' : 'var(--color-ink)'}
                stroke="var(--color-canvas)"
                strokeWidth={3}
              />
            </g>
          )}
          {turning && handle && chosenPlacement && (
            <text x={handle.to.x} y={handle.to.y - 26}>
              {Math.round(chosenPlacement.rotation)}°
            </text>
          )}
        </svg>
      )}
      <div className="absolute right-3 bottom-4 flex gap-2">
        <Button
          size={BUTTON_SIZE.SMALL}
          className="w-11 !px-0"
          aria-label="Zoom out"
          data-name=""
          disabled={!closeUp}
          onClick={() => zoomBy(1 / BUTTON_ZOOM)}
        >
          <Minus />
        </Button>
        <Button
          size={BUTTON_SIZE.SMALL}
          className="w-11 !px-0"
          aria-label="Zoom in"
          data-name=""
          onClick={() => zoomBy(BUTTON_ZOOM)}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
};

/** Drawn again only when it changed itself: a stadium has 50,000 seats, and one block is dragged at a time. */
const SectionPlate = memo(
  ({
    section: { id, rows },
    placement,
    chosen,
  }: {
    section: DrawnSection;
    placement: Placement;
    chosen: boolean;
  }) => (
    <g data-part={id} data-chosen={chosen || undefined}>
      <polygon
        className="plate"
        points={placeSection(id, rows, placement)
          .outline.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)
          .join(' ')}
      />
      <path
        className="seat-line"
        d={rowsPath(rows, placement.curveRadius)}
        transform={`translate(${placement.x} ${placement.y}) rotate(${placement.rotation})`}
      />
    </g>
  ),
);
SectionPlate.displayName = 'SectionPlate';

const nameOf = (section: DrawnSection, placement: Placement | undefined) => {
  if (!placement) {
    return [];
  }
  const { box, centre } = placeSection(section.id, section.rows, placement);
  return [{ id: section.id, name: section.name, at: centre, width: box.right - box.left }];
};

/** On the side the section faces, always equally far on the screen. */
const handleOf = (
  { x, y, rotation }: Placement,
  camera: Camera,
  view: View,
): { from: Point; to: Point } => {
  return {
    from: toScreen(camera, view, { x, y }),
    to: toScreen(camera, view, pointIn({ x, y, rotation }, 0, -HANDLE_AWAY / camera.scale)),
  };
};

const sizeOf = ({ left, right, top, bottom }: Box) => Math.max(right - left, bottom - top);
const withAir = ({ left, right, top, bottom }: Box): Box => {
  const air = sizeOf({ left, right, top, bottom }) * AIR;
  return { left: left - air, right: right + air, top: top - air, bottom: bottom + air };
};
const isWithin = (box: Box, frame: Box) =>
  box.left >= frame.left &&
  box.right <= frame.right &&
  box.top >= frame.top &&
  box.bottom <= frame.bottom;

const pointOf = (event: PointerEvent<SVGSVGElement>): Point => {
  const { left, top } = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - left, y: event.clientY - top };
};
