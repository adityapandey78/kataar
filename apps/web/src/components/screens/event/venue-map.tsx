'use client';

import { type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { between, type Camera, fit, keepInside, toMap, type View, zoomAt } from '@/lib/camera';
import { formatPrice, plural } from '@/lib/format';
import { priceColours } from '@/lib/price-colours';
import { boxAround, hit, type Point } from '@/lib/seat-geometry';
import type { EventSection } from '@/lib/types';
import type { VenueMapData } from '../props';
import type { VenueMapScene } from './venue-map-scene';

const MARGIN = 18;
const MOVE_MS = 420;
/** Below this many pixels a seat is too small to hit, so a tap goes closer instead of picking. */
const PICK_SCALE = 18;
const CLOSE_UP = 30;
/** A finger wobbles this many pixels during a tap. */
const TAP_SLOP = 6;
const BUTTON_ZOOM = 2;
/** Room a note needs to each side of its point, and above it. */
const NOTE_REACH = 132;
const NOTE_HEIGHT = 56;

interface Props {
  map: VenueMapData;
  sections: EventSection[];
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
export function VenueMap({ map, sections, canChoose, whyNot, limit, onToggleSeat, onStandingSection }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<VenueMapScene>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [zoomed, setZoomed] = useState(false);
  const [note, setNote] = useState<(Point & { text: string }) | null>(null);

  const { stage, sections: placed, isFree, isSelected } = map;
  const box = useMemo(() => {
    const corners = placed.flatMap((section) => section.outline);
    if (stage) corners.push({ x: stage.x - stage.width / 2, y: stage.y - stage.depth / 2 }, { x: stage.x + stage.width / 2, y: stage.y + stage.depth / 2 });
    return boxAround(corners);
  }, [placed, stage]);

  // The camera lives outside React: it changes on every frame of a gesture, and only the canvas needs to know.
  const view = useRef<View>({ width: 1, height: 1 });
  const camera = useRef<Camera>({ x: 0, y: 0, scale: 1 });
  const frame = useRef(0);
  const motion = useRef<{ from: Camera; to: Camera; startedAt: number } | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const travelled = useRef(0);

  const whole = useCallback(() => fit(box, view.current, MARGIN), [box]);

  /** Draws at the next frame, however many things ask before it. */
  const redraw = useCallback(() => {
    if (frame.current !== 0) return;
    const paint = (now: number) => {
      frame.current = 0;
      if (motion.current) {
        const { from, to, startedAt } = motion.current;
        const progress = Math.min(1, Math.max(0, now - startedAt) / MOVE_MS);
        camera.current = between(from, to, 1 - (1 - progress) ** 3);
        if (progress < 1) frame.current = requestAnimationFrame(paint);
        else motion.current = null;
      }
      scene.current?.draw(camera.current);
      setZoomed(camera.current.scale > whole().scale * 1.02);
    };
    frame.current = requestAnimationFrame(paint);
  }, [whole]);

  const look = useCallback(
    (next: Camera) => {
      motion.current = null;
      camera.current = keepInside(next, whole(), box);
      setNote(null);
      redraw();
    },
    [box, whole, redraw],
  );

  const glideTo = useCallback(
    (next: Camera) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return look(next);
      motion.current = { from: camera.current, to: keepInside(next, whole(), box), startedAt: performance.now() };
      setNote(null);
      redraw();
    },
    [box, whole, look, redraw],
  );

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let current = true;
    const colours = priceColours(sections);
    const looks = Object.fromEntries(sections.map(({ id, name, priceMinor, currency }) => [id, { text: `${name}\n${formatPrice(priceMinor, currency)}`, colour: colours[id]! }]));
    const watcher = new ResizeObserver(() => {
      const wasWhole = camera.current.scale <= whole().scale * 1.02;
      view.current = { width: element.clientWidth, height: element.clientHeight };
      scene.current?.resize(view.current);
      look(wasWhole ? whole() : camera.current);
    });
    const start = async () => {
      // PixiJS is large, and only venues with a map need it
      const { createVenueMapScene } = await import('./venue-map-scene');
      const created = await createVenueMapScene(placed, stage, looks, getComputedStyle(element).fontFamily);
      if (!current) return created.destroy();
      scene.current = created;
      created.canvas.setAttribute('aria-hidden', 'true');
      created.canvas.addEventListener('webglcontextrestored', redraw); // phones take a background tab's graphics memory
      element.prepend(created.canvas);
      watcher.observe(element);
      setStatus('ready');
    };
    start().catch(() => current && setStatus('failed')); // no WebGL: the list below still sells every seat
    return () => {
      current = false;
      watcher.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      scene.current?.canvas.remove();
      scene.current?.destroy();
      scene.current = null;
      setStatus('loading');
    };
  }, [placed, stage, sections, whole, look, redraw]);

  useEffect(() => {
    if (status !== 'ready') return;
    scene.current?.setSeats((index) => {
      if (isSelected(index)) return 'yours';
      return isFree(index) ? 'free' : 'taken';
    });
    redraw();
  }, [status, isFree, isSelected, redraw]);

  // React's own wheel listener cannot stop the page from zooming
  useEffect(() => {
    const element = host.current;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return; // a plain scroll belongs to the page; a trackpad pinch arrives as ctrl
      event.preventDefault();
      const { left, top } = element!.getBoundingClientRect();
      look(zoomAt(camera.current, view.current, { x: event.clientX - left, y: event.clientY - top }, camera.current.scale * Math.exp(-event.deltaY * 0.01)));
    };
    element?.addEventListener('wheel', onWheel, { passive: false });
    return () => element?.removeEventListener('wheel', onWheel);
  }, [look]);

  const nameOf = (id: string) => sections.find((section) => section.id === id)?.name ?? '';
  const under = (at: Point) => hit(placed, toMap(camera.current, view.current, at));

  /** Says something above a point, without leaving the map. */
  const say = (at: Point, text: string) => setNote({ x: Math.min(view.current.width - NOTE_REACH, Math.max(NOTE_REACH, at.x)), y: Math.max(NOTE_HEIGHT, at.y), text });

  const tap = (at: Point) => {
    const found = under(at);
    if (!found) return;
    if (!found.seat) return onStandingSection(found.section.id);
    if (camera.current.scale < PICK_SCALE) return glideTo({ ...toMap(camera.current, view.current, at), scale: CLOSE_UP });
    const { index } = found.seat;
    const mine = isSelected(index);
    if (whyNot && isFree(index)) return say(at, whyNot);
    if (canChoose && !mine && isFree(index) && limit !== null) return say(at, `That is the limit of ${plural(limit, 'ticket')}`);
    if (canChoose && (mine || isFree(index))) onToggleSeat(index);
    describe(at);
  };

  const describe = (at: Point) => {
    const found = camera.current.scale < PICK_SCALE ? null : under(at);
    if (!found?.seat) return setNote(null);
    const { section, seat } = found;
    const open = isFree(seat.index) || isSelected(seat.index);
    say(at, `${nameOf(section.id)}, row ${seat.row}, seat ${seat.number}${open ? '' : ', taken'}`);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) travelled.current = 0;
    pointers.current.set(event.pointerId, pointOf(event));
    motion.current = null;
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const at = pointOf(event);
    const before = pointers.current.get(event.pointerId);
    if (!before) return describe(at); // a mouse passing over
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, at);
    travelled.current += Math.hypot(at.x - before.x, at.y - before.y);
    if (travelled.current < TAP_SLOP) return;
    // Two fingers: keep the map under both. One: keep it under that one.
    const hold = other ? middle(before, other) : before;
    const now = other ? middle(at, other) : at;
    const spread = other ? Math.hypot(at.x - other.x, at.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y)) : 1;
    const { scale } = camera.current;
    const panned = { ...camera.current, x: camera.current.x - (now.x - hold.x) / scale, y: camera.current.y - (now.y - hold.y) / scale };
    look(zoomAt(panned, view.current, now, scale * spread));
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const wasDown = pointers.current.delete(event.pointerId);
    if (wasDown && pointers.current.size === 0 && travelled.current < TAP_SLOP) tap(pointOf(event));
  };

  const zoomBy = (factor: number) => glideTo({ ...camera.current, scale: camera.current.scale * factor });

  if (status === 'failed') return null;
  return (
    <>
      <div className="relative mt-6 aspect-square lg:aspect-auto lg:h-[min(62svh,36rem)] overflow-hidden rounded-xl bg-[#0d0b0f] shadow-[inset_0_0_0_1px_var(--color-line)]">
        <div
          ref={host}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a picture drawn inside by WebGL, not a file
          role="img"
          aria-label="Map of the venue. Every section and seat is also in the list below."
          // From afar an up or down swipe scrolls the page; close up it moves the map
          className={`absolute inset-0 select-none [&_canvas]:pointer-events-none [&_canvas]:absolute ${zoomed ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-zoom-in touch-pan-y'}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
          onPointerLeave={(event) => event.pointerType === 'mouse' && setNote(null)}
        />
        {status === 'loading' && (
          <output className="absolute inset-0 grid place-items-center">
            <span aria-hidden className="spinner" />
            <span className="sr-only">Loading the map</span>
          </output>
        )}
        {note && (
          <p aria-hidden className="figures pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+1.6rem)] rounded-md bg-ink px-2.5 py-1 text-[0.9375rem] font-bold max-w-64 truncate text-canvas" style={{ left: note.x, top: note.y }}>
            {note.text}
          </p>
        )}
        <div className="absolute right-3 bottom-4 flex gap-2">
          {zoomed && (
            <Button size="small" onClick={() => glideTo(whole())}>
              Whole venue
            </Button>
          )}
          <Button size="small" className="w-11 !px-0 text-xl" aria-label="Zoom out" disabled={!zoomed} onClick={() => zoomBy(1 / BUTTON_ZOOM)}>
            −
          </Button>
          <Button size="small" className="w-11 !px-0 text-xl" aria-label="Zoom in" onClick={() => zoomBy(BUTTON_ZOOM)}>
            +
          </Button>
        </div>
      </div>
      <Legend sections={sections} />
    </>
  );
}

function Legend({ sections }: { sections: EventSection[] }) {
  const colours = priceColours(sections);
  const prices = [...new Map(sections.filter(({ kind }) => kind === 'reserved').map((section) => [section.priceMinor, section])).values()];
  return (
    <ul aria-label="Seat colours on the map" className="figures mt-4 mb-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem] text-mute">
      {prices
        .toSorted((a, b) => b.priceMinor - a.priceMinor)
        .map(({ id, priceMinor, currency }) => (
          <li key={id} className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-[3px]" style={{ background: colours[id] }} />
            {formatPrice(priceMinor, currency)}
          </li>
        ))}
      <li className="flex items-center gap-2">
        <span aria-hidden>×</span>
        Taken
      </li>
    </ul>
  );
}

function pointOf(event: PointerEvent<HTMLElement>): Point {
  const { left, top } = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - left, y: event.clientY - top };
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
