import { MAX_SCALE, toMap } from '@/common/helpers/camera';
import { findAtPoint } from '@/common/helpers/seat-geometry';
import type { Point } from '@/common/types/helpers';
import { PICK_SCALE } from '@/modules/event/constants/seat-map';
import { MAP_PRESS } from '@/modules/event/constants/seats';
import type { MapTarget } from '@/modules/event/types/components';
import type { MapLook, MapSeats } from '@/modules/event/types/helpers';

export const findMapTarget = (
  point: Point,
  { camera, view, isWholeShown }: MapLook,
  { sections, placedSections, isFree, isSelected, canChoose, canExplain }: MapSeats,
): MapTarget => {
  const found = findAtPoint(placedSections, toMap(camera, view, point));
  if (found && !found.seat) {
    return { press: MAP_PRESS.OPEN_SECTION, sectionId: found.section.id };
  }
  if (!found?.seat || camera.scale < PICK_SCALE) {
    // Between the seats a tap only goes closer from afar: once closer, it is where one takes hold of the map
    const canZoomIn = (found !== null || isWholeShown) && camera.scale < MAX_SCALE;
    return { press: canZoomIn ? MAP_PRESS.ZOOM_IN : MAP_PRESS.NOTHING };
  }

  const { section, seat } = found;
  const isMine = isSelected?.(seat.index) ?? false;
  const isSeatFree = isFree?.(seat.index) ?? false;
  const canPick = (isMine && canChoose) || (isSeatFree && (canChoose || canExplain));
  const sectionName = sections.find(({ id }) => id === section.id)?.name ?? '';
  const isTaken = !isSeatFree && !isMine;
  return {
    press: canPick ? MAP_PRESS.PICK : MAP_PRESS.EXPLAIN,
    index: seat.index,
    isSelected: isMine,
    isFree: isSeatFree,
    label: `${sectionName}, row ${seat.row}, seat ${seat.number}${isTaken ? ', taken' : ''}`,
  };
};
