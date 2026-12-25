'use client';
import {
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SECTION_KIND } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Cross, Minus, Plus } from '@/common/components/icons';
import { Loading, LoadError } from '@/common/components/waiting';
import { MOUSE } from '@/common/constants/keyboard';
import { BUTTON_SIZE, LOADER_BOX } from '@/common/constants/looks';
import { SOUND } from '@/common/constants/sounds';
import {
  between,
  type Camera,
  fit,
  keepInside,
  MAX_SCALE,
  toMap,
  type View,
  zoomAt,
} from '@/common/helpers/camera';
import { formatPrice, plural } from '@/common/helpers/format';
import { priceColours } from '@/common/helpers/price-colours';
import {
  boxAround,
  cornersOf,
  hit,
  nearestSeats,
  type PlacedSection,
  type Point,
  stageBox,
} from '@/common/helpers/seat-geometry';
import { play } from '@/common/helpers/sound';
import type { EventSection } from '@/common/types/event';
import {
  BUTTON_ZOOM,
  CLOSE_UP,
  MARGIN,
  MOVE_MS,
  NOTE_HEIGHT,
  NOTE_REACH,
  PICK_SCALE,
  TAP_SLOP,
} from '@/modules/event/constants/seat-map';
import { MAP_PRESS, MAP_STATUS, SEAT_STATE } from '@/modules/event/constants/seats';
import type { VenueMapScene } from '@/modules/event/helpers/venue-map-scene';
import type { VenueMapData } from '@/modules/event/types';

type Target =
  | { does: typeof MAP_PRESS.NOTHING | typeof MAP_PRESS.ZOOM_IN }
  | { does: typeof MAP_PRESS.OPEN_SECTION; sectionId: string }
  | {
      does: typeof MAP_PRESS.PICK | typeof MAP_PRESS.EXPLAIN;
      index: number;
      mine: boolean;
      free: boolean;
      label: string;
    };

const CURSORS: Record<Target['does'], string> = {
  [MAP_PRESS.NOTHING]: 'cursor-default',
  [MAP_PRESS.ZOOM_IN]: 'cursor-zoom-in',
  [MAP_PRESS.OPEN_SECTION]: 'cursor-pointer',
  [MAP_PRESS.PICK]: 'cursor-pointer',
  [MAP_PRESS.EXPLAIN]: 'cursor-not-allowed',
};
/** The whole venue shows, give or take a rounding. */
const WHOLE = 1.02;

const NO_SECTIONS: PlacedSection[] = [];

interface Props {
  /** Null while it loads. Its place is there from the start, so that the list below never moves. */
  map: VenueMapData | null;
  /** Why it did not come. */
  error: string | null;
  onRetry(): unknown;
  sections: EventSection[];
  /** Whether it is known which seats are free. While it is not, the map shows none as taken, and does not explain what that looks like. */
  known: boolean;
  /** Whether seats can be picked now; the map can be looked around either way. */
  canChoose: boolean;
  /** What to say when a free seat is tapped but cannot be chosen yet. */
  whyNot: string | null;
  /** Set when the buyer is at the ticket limit. */
  limit: number | null;
  onToggleSeat(index: number): void;
  onStandingSection(id: string): void;
}

/** The whole venue, for eyes and fingers. Everything it does can also be done from the section list, by keyboard and screen reader. */
export const VenueMap = ({
  map,
  error,
  onRetry,
  sections,
  known,
  canChoose,
  whyNot,
  limit,
  onToggleSeat,
  onStandingSection,
}: Props) => {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<VenueMapScene>(null);
  const [status, setStatus] = useState<
    typeof MAP_STATUS.LOADING | typeof MAP_STATUS.READY | typeof MAP_STATUS.FAILED
  >(MAP_STATUS.LOADING);
  const [zoomed, setZoomed] = useState(false);
  const [note, setNote] = useState<
    | (Point & {
        text: string;
        /** How far the edge of the map has pushed it aside. */ pushed: number;
      })
    | null
  >(null);
  const [pointed, setPointed] = useState<Target['does']>(MAP_PRESS.NOTHING);

  const { stage = null, sections: placed = NO_SECTIONS, isFree, isSelected } = map ?? {};
  const box = useMemo(() => {
    const corners = placed.flatMap((section) => section.outline);
    if (stage) {
      corners.push(...cornersOf(stageBox(stage)));
    }
    return boxAround(corners);
  }, [placed, stage]);

  // The camera lives outside React: it changes on every frame of a gesture, and only the canvas needs to know.
  const view = useRef<View>({ width: 1, height: 1 });
  // From further away than any venue needs, so that the first size it gets shows the whole of it. A stadium on a phone needs less than 1
  const camera = useRef<Camera>({ x: 0, y: 0, scale: 0 });
  const frame = useRef(0);
  const motion = useRef<{ from: Camera; to: Camera; startedAt: number } | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const travelled = useRef(0);

  const whole = useCallback(() => fit(box, view.current, MARGIN), [box]);

  /** Draws at the next frame, however many things ask before it. */
  const redraw = useCallback(() => {
    if (frame.current !== 0) {
      return;
    }
    const paint = (now: number) => {
      frame.current = 0;
      if (motion.current) {
        const { from, to, startedAt } = motion.current;
        const progress = Math.min(1, Math.max(0, now - startedAt) / MOVE_MS);
        camera.current = between(from, to, 1 - (1 - progress) ** 3);
        if (progress < 1) {
          frame.current = requestAnimationFrame(paint);
        } else {
          motion.current = null;
        }
      }
      scene.current?.draw(camera.current);
      setZoomed(camera.current.scale > whole().scale * WHOLE);
    };
    frame.current = requestAnimationFrame(paint);
  }, [whole]);

  /** The map moves, so something else is under the mouse. */
  const forgetPoint = useCallback(() => {
    setNote(null);
    setPointed(MAP_PRESS.NOTHING);
  }, []);

  const look = useCallback(
    (next: Camera) => {
      motion.current = null;
      camera.current = keepInside(next, whole(), box);
      forgetPoint();
      redraw();
    },
    [box, whole, forgetPoint, redraw],
  );

  const glideTo = useCallback(
    (next: Camera) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return look(next);
      }
      motion.current = {
        from: camera.current,
        to: keepInside(next, whole(), box),
        startedAt: performance.now(),
      };
      forgetPoint();
      redraw();
    },
    [box, whole, look, forgetPoint, redraw],
  );

  useEffect(() => {
    const element = host.current;
    if (!element || placed === NO_SECTIONS) {
      return;
    }
    let current = true;
    const colours = priceColours(sections);
    const looks = Object.fromEntries(
      sections.map(({ id, name, priceMinor, currency }) => [
        id,
        { text: `${name}\n${formatPrice(priceMinor, currency)}`, colour: colours[id]! },
      ]),
    );
    const watcher = new ResizeObserver(() => {
      const wasWhole = camera.current.scale <= whole().scale * WHOLE;
      view.current = { width: element.clientWidth, height: element.clientHeight };
      scene.current?.resize(view.current);
      look(wasWhole ? whole() : camera.current);
    });
    const start = async () => {
      // PixiJS is large, and only venues with a map need it
      const { createVenueMapScene } = await import('@/modules/event/helpers/venue-map-scene');
      const created = await createVenueMapScene(
        placed,
        stage,
        looks,
        getComputedStyle(element).fontFamily,
      );
      if (!current) {
        return created.destroy();
      }
      scene.current = created;
      created.canvas.setAttribute('aria-hidden', 'true');
      created.canvas.addEventListener('webglcontextrestored', redraw); // phones take a background tab's graphics memory
      element.prepend(created.canvas);
      watcher.observe(element);
      setStatus(MAP_STATUS.READY);
    };
    start().catch(() => current && setStatus(MAP_STATUS.FAILED)); // no WebGL: the list below still sells every seat
    return () => {
      current = false;
      watcher.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      scene.current?.canvas.remove();
      scene.current?.destroy();
      scene.current = null;
      setStatus(MAP_STATUS.LOADING);
    };
  }, [placed, stage, sections, whole, look, redraw]);

  useEffect(() => {
    if (status !== MAP_STATUS.READY || !isFree || !isSelected) {
      return;
    }
    scene.current?.setSeats((index) => {
      if (isSelected(index)) {
        return SEAT_STATE.YOURS;
      }
      return isFree(index) ? SEAT_STATE.FREE : SEAT_STATE.TAKEN;
    });
    redraw();
  }, [status, isFree, isSelected, redraw]);

  // React's own wheel listener cannot stop the page from zooming
  useEffect(() => {
    const element = host.current;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      } // a plain scroll belongs to the page; a trackpad pinch arrives as ctrl
      event.preventDefault();
      if (!scene.current) {
        return;
      }
      const { left, top } = element!.getBoundingClientRect();
      look(
        zoomAt(
          camera.current,
          view.current,
          { x: event.clientX - left, y: event.clientY - top },
          camera.current.scale * Math.exp(-event.deltaY * 0.01),
        ),
      );
    };
    element?.addEventListener('wheel', onWheel, { passive: false });
    return () => element?.removeEventListener('wheel', onWheel);
  }, [look]);

  const nameOf = (id: string) => sections.find((section) => section.id === id)?.name ?? '';

  /** What a tap there does. The mouse shows it beforehand. */
  const targetAt = (at: Point): Target => {
    const { scale } = camera.current;
    const found = hit(placed, toMap(camera.current, view.current, at));
    if (found && !found.seat) {
      return { does: MAP_PRESS.OPEN_SECTION, sectionId: found.section.id };
    }
    // Between the seats a tap only goes closer from afar: once closer, it is where one takes hold of the map
    if (!found?.seat || scale < PICK_SCALE) {
      return {
        does:
          (found || scale <= whole().scale * WHOLE) && scale < MAX_SCALE
            ? MAP_PRESS.ZOOM_IN
            : MAP_PRESS.NOTHING,
      };
    }
    const { section, seat } = found;
    const mine = isSelected?.(seat.index) ?? false;
    const free = isFree?.(seat.index) ?? false;
    const does =
      (mine && canChoose) || (free && (canChoose || whyNot !== null)) ? 'pick' : 'explain';
    return {
      does,
      index: seat.index,
      mine,
      free,
      label: `${nameOf(section.id)}, row ${seat.row}, seat ${seat.number}${free || mine ? '' : ', taken'}`,
    };
  };

  /** Says something above a point, without leaving the map. */
  const say = (at: Point, text: string) => {
    const x = Math.min(view.current.width - NOTE_REACH, Math.max(NOTE_REACH, at.x));
    setNote({ x, y: Math.max(NOTE_HEIGHT, at.y), text, pushed: at.x - x });
  };

  const tap = (at: Point) => {
    const target = targetAt(at);
    switch (target.does) {
      case MAP_PRESS.NOTHING:
        return;
      case MAP_PRESS.OPEN_SECTION:
        return onStandingSection(target.sectionId);
      case MAP_PRESS.ZOOM_IN:
        // On the pitch, or beside the stands, there is nothing to see from close up
        return glideTo({
          ...nearestSeats(placed, toMap(camera.current, view.current, at)),
          scale: Math.max(CLOSE_UP, camera.current.scale * BUTTON_ZOOM),
        });
      case MAP_PRESS.PICK:
        if (whyNot && target.free) {
          return say(at, whyNot);
        }
        if (!target.mine && limit !== null) {
          play(SOUND.LIMIT);
          return say(at, `That is the limit of ${plural(limit, 'ticket')}`);
        }
        onToggleSeat(target.index);
        return say(at, target.label);
      case MAP_PRESS.EXPLAIN:
        return say(at, target.label);
    }
  };

  /** A mouse passes over. */
  const pointAt = (at: Point) => {
    const target = targetAt(at);
    setPointed(target.does);
    if ('label' in target) {
      say(at, target.label);
    } else {
      setNote(null);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !scene.current) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) {
      travelled.current = 0;
    }
    pointers.current.set(event.pointerId, pointOf(event));
    motion.current = null;
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!scene.current) {
      return;
    }
    const at = pointOf(event);
    const before = pointers.current.get(event.pointerId);
    if (!before) {
      return pointAt(at);
    }
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, at);
    travelled.current += Math.hypot(at.x - before.x, at.y - before.y);
    if (travelled.current < TAP_SLOP) {
      return;
    }
    // Two fingers: keep the map under both. One: keep it under that one.
    const hold = other ? middle(before, other) : before;
    const now = other ? middle(at, other) : at;
    const spread = other
      ? Math.hypot(at.x - other.x, at.y - other.y) /
        Math.max(1, Math.hypot(before.x - other.x, before.y - other.y))
      : 1;
    const { scale } = camera.current;
    const panned = {
      ...camera.current,
      x: camera.current.x - (now.x - hold.x) / scale,
      y: camera.current.y - (now.y - hold.y) / scale,
    };
    look(zoomAt(panned, view.current, now, scale * spread));
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const wasDown = pointers.current.delete(event.pointerId);
    if (wasDown && pointers.current.size === 0 && travelled.current < TAP_SLOP) {
      tap(pointOf(event));
    }
  };

  const zoomBy = (factor: number) =>
    glideTo({ ...camera.current, scale: camera.current.scale * factor });

  if (status === MAP_STATUS.FAILED) {
    return null;
  }
  return (
    <>
      <div className="relative mt-6 aspect-square lg:aspect-auto lg:h-[min(62svh,36rem)] overflow-hidden rounded-xl bg-[#0d0b0f] shadow-[inset_0_0_0_1px_var(--color-line)]">
        <div
          ref={host}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a picture drawn inside by WebGL, not a file
          role="img"
          aria-label="Map of the venue. Every section and seat is also in the list below."
          // From afar an up or down swipe scrolls the page; close up it moves the map
          className={`absolute inset-0 select-none [&_canvas]:pointer-events-none [&_canvas]:absolute ${zoomed ? 'touch-none' : 'touch-pan-y'} ${pointed === MAP_PRESS.NOTHING && zoomed ? 'cursor-grab active:cursor-grabbing' : CURSORS[pointed]}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
          onPointerLeave={(event) => event.pointerType === MOUSE && setNote(null)}
        />
        {status === MAP_STATUS.LOADING && (
          <div className="absolute inset-0 grid place-items-center px-5 text-mute">
            {error ? (
              <LoadError onRetry={onRetry}>
                The map did not load. You can still choose from the list.
              </LoadError>
            ) : (
              <Loading what="the map" box={LOADER_BOX.DARK} />
            )}
          </div>
        )}
        {note && (
          <p
            aria-hidden
            className="note-arrow figures pointer-events-none absolute z-10 max-w-64 -translate-x-1/2 -translate-y-[calc(100%+1.6rem)] rounded-md bg-ink px-2.5 py-1 text-[0.9375rem] font-bold text-canvas"
            style={
              {
                left: note.x,
                top: note.y,
                '--arrow': `clamp(13px, calc(50% + ${note.pushed}px), calc(100% - 13px))`,
              } as CSSProperties
            }
          >
            <span className="block truncate">{note.text}</span>
          </p>
        )}
        <div
          className={`absolute right-3 bottom-4 flex gap-2 ${status === MAP_STATUS.READY ? '' : 'invisible'}`}
        >
          {zoomed && (
            <Button size={BUTTON_SIZE.SMALL} onClick={() => glideTo(whole())}>
              Whole venue
            </Button>
          )}
          <Button
            size={BUTTON_SIZE.SMALL}
            className="w-11 !px-0"
            aria-label="Zoom out"
            data-name=""
            disabled={!zoomed}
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
      <Legend sections={sections} known={known} />
    </>
  );
};

const Legend = ({ sections, known }: { sections: EventSection[]; known: boolean }) => {
  const colours = priceColours(sections);
  const prices = [
    ...new Map(
      sections
        .filter(({ kind }) => kind === SECTION_KIND.RESERVED)
        .map((section) => [section.priceMinor, section]),
    ).values(),
  ];
  return (
    <ul
      aria-label="Seat colours on the map"
      className="figures mt-4 mb-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem] text-mute"
    >
      {prices
        .toSorted((a, b) => b.priceMinor - a.priceMinor)
        .map(({ id, priceMinor, currency }) => (
          <li key={id} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-3 rounded-[3px]"
              style={{ background: colours[id] }}
            />
            {formatPrice(priceMinor, currency)}
          </li>
        ))}
      {known && (
        <li className="flex items-center gap-2">
          <Cross className="size-3.5" />
          Taken
        </li>
      )}
    </ul>
  );
};

const pointOf = (event: PointerEvent<HTMLElement>): Point => {
  const { left, top } = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - left, y: event.clientY - top };
};

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
