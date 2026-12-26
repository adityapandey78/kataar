import type { CSSProperties } from 'react';
import { SECTION_KIND } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Cross } from '@/common/components/icons';
import { ZoomButtons } from '@/common/components/zoom-buttons';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { formatPrice } from '@/common/helpers/format';
import { priceColours } from '@/common/helpers/price-colours';
import type { EventSection } from '@/common/types/event';
import { ZOOM_FACTOR } from '@/modules/event/constants/seat-map';
import type { MapControlsProps, MapNoteContent } from '@/modules/event/types/components';

export const MapNote = ({ x, y, text, pushedBy }: MapNoteContent) => (
  <p
    aria-hidden
    className="note-arrow figures pointer-events-none absolute z-10 max-w-64 -translate-x-1/2 -translate-y-[calc(100%+1.6rem)] rounded-md bg-ink px-2.5 py-1 text-[0.9375rem] font-bold text-canvas"
    style={
      {
        left: x,
        top: y,
        '--arrow': `clamp(13px, calc(50% + ${pushedBy}px), calc(100% - 13px))`,
      } as CSSProperties
    }
  >
    <span className="block truncate">{text}</span>
  </p>
);

export const MapControls = ({ isReady, isZoomed, onShowWhole, onZoom }: MapControlsProps) => (
  <ZoomButtons
    factor={ZOOM_FACTOR}
    canZoomOut={isZoomed}
    className={isReady ? '' : 'invisible'}
    onZoom={onZoom}
  >
    {isZoomed && (
      <Button size={BUTTON_SIZE.SMALL} onClick={onShowWhole}>
        Whole venue
      </Button>
    )}
  </ZoomButtons>
);

export const MapLegend = ({
  sections,
  isAvailabilityKnown,
}: {
  sections: EventSection[];
  isAvailabilityKnown: boolean;
}) => {
  const colours = priceColours(sections);
  const reservedSections = sections.filter(({ kind }) => kind === SECTION_KIND.RESERVED);
  const sectionByPrice = new Map(reservedSections.map((section) => [section.priceMinor, section]));
  const dearestFirst = [...sectionByPrice.values()].toSorted((a, b) => b.priceMinor - a.priceMinor);
  return (
    <ul
      aria-label="Seat colours on the map"
      className="figures mt-4 mb-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem] text-mute"
    >
      {dearestFirst.map(({ id, priceMinor, currency }) => (
        <li key={id} className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-[3px]" style={{ background: colours[id] }} />
          {formatPrice(priceMinor, currency)}
        </li>
      ))}
      {isAvailabilityKnown && (
        <li className="flex items-center gap-2">
          <Cross className="size-3.5" />
          Taken
        </li>
      )}
    </ul>
  );
};
