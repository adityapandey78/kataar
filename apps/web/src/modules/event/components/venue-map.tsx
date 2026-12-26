'use client';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Loading, LoadError } from '@/common/components/waiting';
import { MOUSE } from '@/common/constants/keyboard';
import { LOADER_BOX } from '@/common/constants/looks';
import { boxAround, cornersOf, stageBox } from '@/common/helpers/seat-geometry';
import { MapControls, MapLegend, MapNote } from '@/modules/event/components/map-overlays';
import { MAP_PRESS, MAP_STATUS, type MapPress } from '@/modules/event/constants/seats';
import { useMapCamera } from '@/modules/event/hooks/use-map-camera';
import { useMapGestures } from '@/modules/event/hooks/use-map-gestures';
import { useMapPresses } from '@/modules/event/hooks/use-map-presses';
import { NO_SECTIONS, useVenueMapScene } from '@/modules/event/hooks/use-venue-map-scene';
import type { MapNoteContent, VenueMapProps } from '@/modules/event/types/components';
import type { VenueMapScene } from '@/modules/event/types/helpers';

const CURSORS: Record<MapPress, string> = {
  [MAP_PRESS.NOTHING]: 'cursor-default',
  [MAP_PRESS.ZOOM_IN]: 'cursor-zoom-in',
  [MAP_PRESS.OPEN_SECTION]: 'cursor-pointer',
  [MAP_PRESS.PICK]: 'cursor-pointer',
  [MAP_PRESS.EXPLAIN]: 'cursor-not-allowed',
};

/** Everything it does can also be done from the section list, by keyboard and screen reader. */
export const VenueMap = (props: VenueMapProps) => {
  const { map, error, onRetry, sections, isAvailabilityKnown } = props;
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<VenueMapScene>(null);
  const [note, setNote] = useState<MapNoteContent | null>(null);
  const [pressUnderMouse, setPressUnderMouse] = useState<MapPress>(MAP_PRESS.NOTHING);

  const { stage = null, sections: placedSections = NO_SECTIONS } = map ?? {};
  const venueBox = useMemo(() => {
    const corners = placedSections.flatMap((section) => section.outline);
    return boxAround(stage ? [...corners, ...cornersOf(stageBox(stage))] : corners);
  }, [placedSections, stage]);

  const forgetPoint = useCallback(() => {
    setNote(null);
    setPressUnderMouse(MAP_PRESS.NOTHING);
  }, []);
  const mapCamera = useMapCamera(venueBox, scene, forgetPoint);
  const { camera, isZoomed, glideTo } = mapCamera;
  const status = useVenueMapScene(host, scene, map, sections, mapCamera);

  const { handleTap, handleHover } = useMapPresses(props, placedSections, mapCamera, {
    setNote,
    setPressUnderMouse,
  });
  const gestures = useMapGestures(host, scene, mapCamera, {
    onTap: handleTap,
    onHover: handleHover,
  });

  if (status === MAP_STATUS.FAILED) {
    return null;
  }
  const canGrab = isZoomed && pressUnderMouse === MAP_PRESS.NOTHING;
  const cursor = canGrab ? 'cursor-grab active:cursor-grabbing' : CURSORS[pressUnderMouse];
  return (
    <>
      <div className="relative mt-6 aspect-square lg:aspect-auto lg:h-[min(62svh,36rem)] overflow-hidden rounded-xl bg-[#0d0b0f] shadow-[inset_0_0_0_1px_var(--color-line)]">
        <div
          ref={host}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a picture drawn inside by WebGL, not a file
          role="img"
          aria-label="Map of the venue. Every section and seat is also in the list below."
          // From afar an up or down swipe scrolls the page; close up it moves the map
          className={`absolute inset-0 select-none [&_canvas]:pointer-events-none [&_canvas]:absolute ${isZoomed ? 'touch-none' : 'touch-pan-y'} ${cursor}`}
          {...gestures}
          onPointerLeave={(event) => event.pointerType === MOUSE && setNote(null)}
        />
        {status === MAP_STATUS.LOADING && <MapLoading error={error} onRetry={onRetry} />}
        {note && <MapNote {...note} />}
        <MapControls
          isReady={status === MAP_STATUS.READY}
          isZoomed={isZoomed}
          onShowWhole={() => glideTo(mapCamera.fitWhole())}
          onZoom={(factor) => glideTo({ ...camera.current, scale: camera.current.scale * factor })}
        />
      </div>
      <MapLegend sections={sections} isAvailabilityKnown={isAvailabilityKnown} />
    </>
  );
};

const MapLoading = ({ error, onRetry }: Pick<VenueMapProps, 'error' | 'onRetry'>) => (
  <div className="absolute inset-0 grid place-items-center px-5 text-mute">
    {error ? (
      <LoadError onRetry={onRetry}>
        The map did not load. You can still choose from the list.
      </LoadError>
    ) : (
      <Loading what="the map" box={LOADER_BOX.DARK} />
    )}
  </div>
);
