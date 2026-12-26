'use client';
import { SOUND } from '@/common/constants/sounds';
import { toMap } from '@/common/helpers/camera';
import { plural } from '@/common/helpers/format';
import { nearestSeats } from '@/common/helpers/seat-geometry';
import { playSound } from '@/common/helpers/sound';
import type { PlacedSection, Point } from '@/common/types/helpers';
import {
  CLOSE_UP_SCALE,
  NOTE_HEIGHT,
  NOTE_SIDE_ROOM,
  ZOOM_FACTOR,
} from '@/modules/event/constants/seat-map';
import { MAP_PRESS } from '@/modules/event/constants/seats';
import { findMapTarget } from '@/modules/event/helpers/map-target';
import type { VenueMapProps } from '@/modules/event/types/components';
import type { MapCamera, UseMapPressesOptions } from '@/modules/event/types/hooks';

export const useMapPresses = (
  props: VenueMapProps,
  placedSections: PlacedSection[],
  { camera, view, isWholeShown, glideTo }: MapCamera,
  { setNote, setPressUnderMouse }: UseMapPressesOptions,
) => {
  const showNote = (point: Point, text: string) => {
    const x = Math.min(view.current.width - NOTE_SIDE_ROOM, Math.max(NOTE_SIDE_ROOM, point.x));
    setNote({ x, y: Math.max(NOTE_HEIGHT, point.y), text, pushedBy: point.x - x });
  };

  const targetAt = (point: Point) =>
    findMapTarget(
      point,
      {
        camera: camera.current,
        view: view.current,
        isWholeShown: isWholeShown(),
      },
      {
        sections: props.sections,
        placedSections,
        isFree: props.map?.isFree,
        isSelected: props.map?.isSelected,
        canChoose: props.canChoose,
        canExplain: props.cannotChooseReason !== null,
      },
    );

  const handleTap = (point: Point) => {
    const target = targetAt(point);
    switch (target.press) {
      case MAP_PRESS.NOTHING:
        return;
      case MAP_PRESS.OPEN_SECTION:
        return props.onStandingSection(target.sectionId);
      case MAP_PRESS.ZOOM_IN:
        // On the pitch, or beside the stands, there is nothing to see from close up
        return glideTo({
          ...nearestSeats(placedSections, toMap(camera.current, view.current, point)),
          scale: Math.max(CLOSE_UP_SCALE, camera.current.scale * ZOOM_FACTOR),
        });
      case MAP_PRESS.PICK:
        if (props.cannotChooseReason && target.isFree) {
          return showNote(point, props.cannotChooseReason);
        }
        if (!target.isSelected && props.reachedLimit !== null) {
          playSound(SOUND.LIMIT);
          return showNote(point, `That is the limit of ${plural(props.reachedLimit, 'ticket')}`);
        }
        props.onToggleSeat(target.index);
        return showNote(point, target.label);
      case MAP_PRESS.EXPLAIN:
        return showNote(point, target.label);
    }
  };

  const handleHover = (point: Point) => {
    const target = targetAt(point);
    setPressUnderMouse(target.press);
    if ('label' in target) {
      showNote(point, target.label);
    } else {
      setNote(null);
    }
  };

  return { handleTap, handleHover };
};
