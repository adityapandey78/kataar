'use client';
import { type RefObject, useEffect, useState } from 'react';
import { formatPrice } from '@/common/helpers/format';
import { logFailure } from '@/common/helpers/log-failure';
import { priceColours } from '@/common/helpers/price-colours';
import type { EventSection } from '@/common/types/event';
import type { PlacedSection } from '@/common/types/helpers';
import { MAP_STATUS, type MapStatus, SEAT_STATE } from '@/modules/event/constants/seats';
import type { VenueMapData } from '@/modules/event/types/event';
import type { VenueMapScene } from '@/modules/event/types/helpers';
import type { MapCamera } from '@/modules/event/types/hooks';

/** Stable, so that a map that still loads starts nothing. */
export const NO_SECTIONS: PlacedSection[] = [];

export const useVenueMapScene = (
  hostRef: RefObject<HTMLElement | null>,
  sceneRef: RefObject<VenueMapScene | null>,
  map: VenueMapData | null,
  sections: EventSection[],
  { resize, redraw, cancelRedraw }: MapCamera,
): MapStatus => {
  const [status, setStatus] = useState<MapStatus>(MAP_STATUS.LOADING);
  const { stage = null, sections: placedSections = NO_SECTIONS, isFree, isSelected } = map ?? {};

  useEffect(() => {
    const element = hostRef.current;
    if (!element || placedSections === NO_SECTIONS) {
      return;
    }
    let isCurrent = true;
    const watcher = new ResizeObserver(() =>
      resize({ width: element.clientWidth, height: element.clientHeight }),
    );
    const start = async () => {
      // PixiJS is large, and only venues with a map need it
      const { createVenueMapScene } = await import('@/modules/event/helpers/venue-map-scene');
      const created = await createVenueMapScene(
        placedSections,
        stage,
        sectionLooks(sections),
        getComputedStyle(element).fontFamily,
      );
      if (!isCurrent) {
        return created.destroy();
      }
      sceneRef.current = created;
      created.canvas.setAttribute('aria-hidden', 'true');
      created.canvas.addEventListener('webglcontextrestored', redraw); // phones take a background tab's graphics memory
      element.prepend(created.canvas);
      watcher.observe(element);
      setStatus(MAP_STATUS.READY);
    };
    start().catch((failure: unknown) => {
      logFailure(failure);
      // No WebGL, most likely. The list below still sells every seat
      if (isCurrent) {
        setStatus(MAP_STATUS.FAILED);
      }
    });
    return () => {
      isCurrent = false;
      watcher.disconnect();
      cancelRedraw();
      sceneRef.current?.canvas.remove();
      sceneRef.current?.destroy();
      sceneRef.current = null;
      setStatus(MAP_STATUS.LOADING);
    };
  }, [hostRef, sceneRef, placedSections, stage, sections, resize, redraw, cancelRedraw]);

  useEffect(() => {
    if (status !== MAP_STATUS.READY || !isFree || !isSelected) {
      return;
    }
    sceneRef.current?.setSeats((index) => {
      if (isSelected(index)) {
        return SEAT_STATE.YOURS;
      }
      return isFree(index) ? SEAT_STATE.FREE : SEAT_STATE.TAKEN;
    });
    redraw();
  }, [sceneRef, status, isFree, isSelected, redraw]);

  return status;
};

const sectionLooks = (sections: EventSection[]) => {
  const colours = priceColours(sections);
  return Object.fromEntries(
    sections.map(({ id, name, priceMinor, currency }) => [
      id,
      { text: `${name}\n${formatPrice(priceMinor, currency)}`, colour: colours[id]! },
    ]),
  );
};
