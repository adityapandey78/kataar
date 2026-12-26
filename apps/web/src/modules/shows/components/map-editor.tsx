'use client';
import { useMemo, useState } from 'react';
import { Button } from '@/common/components/button';
import { Return, Trash } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { LeaveDialog } from '@/modules/shows/components/leave-dialog';
import { MapCanvas } from '@/modules/shows/components/map-canvas';
import { MapFields } from '@/modules/shows/components/map-fields';
import { arrangeSections } from '@/modules/shows/helpers/map-arrangement';
import { findOverlaps } from '@/modules/shows/helpers/map-overlaps';
import { STAGE } from '@/modules/shows/helpers/venue-map';
import { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import { useVenueMap } from '@/modules/shows/hooks/use-venue-map';
import type { VenueWithMap } from '@/modules/shows/types/services';

const MAX_LISTED_OVERLAPS = 3;

export const MapEditor = ({ venue }: { venue: VenueWithMap }) => {
  const venueMap = useVenueMap(venue);
  const { sections, map, error } = venueMap;
  const { drawing, settledDrawing } = map;
  const guard = useLeaveGuard(venueMap.hasChanges);
  const overlaps = useMemo(
    () => findOverlaps(sections, settledDrawing),
    [sections, settledDrawing],
  );
  const [pressedPart, setPressedPart] = useState(sections[0]!.id);
  // Undo can take the chosen stage away
  const isStageGone = pressedPart === STAGE && !drawing.stage;
  const chosenPart = isStageGone ? sections[0]!.id : pressedPart;
  return (
    <section
      aria-label="Map"
      className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="min-w-0">
        <MapCanvas
          sections={sections}
          drawing={drawing}
          settledDrawing={settledDrawing}
          editing={{
            chosenPart,
            onChoose: setPressedPart,
            onDrag: map.drag,
            onChange: map.change,
          }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-x-6">
          <TextButton disabled={!map.canUndo} onClick={map.undo}>
            <Return />
            Undo
          </TextButton>
          <TextButton onClick={() => map.change(arrangeSections(sections), 'arrange')}>
            Arrange in rows
          </TextButton>
          <p className="text-[0.9375rem] text-mute">
            Drag a section to move it, or its handle to turn it.
          </p>
        </div>
      </div>
      <div className="grid gap-6">
        <MapFields
          sections={sections}
          drawing={drawing}
          chosenPart={chosenPart}
          onChoose={setPressedPart}
          onChange={map.change}
        />
        {/* Always there, so that a note that comes is read out */}
        <div aria-live="polite" className="contents">
          {overlaps.length > 0 && (
            <Notice tone={NOTICE_TONE.CAREFUL} title="Sections on top of each other">
              <OverlapList pairs={overlaps} />
              Buyers may press the wrong one. Drag one of them away, or press Arrange in rows.
            </Notice>
          )}
        </div>
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveMapButtons venueMap={venueMap} />
      </div>
      <LeaveDialog guard={guard} body="What you changed on this map will be lost." />
    </section>
  );
};

const SaveMapButtons = ({
  venueMap: { savedMap, hasChanges, save, remove, isSaving, isRemoving, saveButtonRef },
}: {
  venueMap: ReturnType<typeof useVenueMap>;
}) => (
  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5">
    <Button
      ref={saveButtonRef}
      busy={isSaving}
      disabled={savedMap !== null && !hasChanges}
      aria-disabled={isRemoving}
      onClick={() => !isRemoving && void save()}
    >
      Save map
    </Button>
    {savedMap && (
      // Not switched off while it is busy: that would take the keyboard away from it
      <TextButton
        disabled={isSaving}
        aria-disabled={isRemoving}
        onClick={() => !isRemoving && void remove(savedMap)}
      >
        {isRemoving ? <span aria-hidden className="spinner" /> : <Trash />}
        Remove map
      </TextButton>
    )}
  </div>
);

const OverlapList = ({ pairs }: { pairs: [string, string][] }) => {
  if (pairs.length === 1) {
    return `${pairs[0]!.join(' and ')}. `;
  }
  const moreCount = pairs.length - MAX_LISTED_OVERLAPS;
  return (
    <>
      <ul className="my-1">
        {pairs.slice(0, MAX_LISTED_OVERLAPS).map((pair) => (
          <li key={pair.join(' ')}>{pair.join(' and ')}</li>
        ))}
      </ul>
      {moreCount > 0 && <p>And {moreCount} more.</p>}
    </>
  );
};
