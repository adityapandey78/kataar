'use client';
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Return, Trash } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { MapCanvas } from '@/modules/shows/components/map-canvas';
import { MapFields } from '@/modules/shows/components/map-fields';
import { mapSaved, mapTakenAway } from '@/modules/shows/helpers/says';
import {
  arranged,
  drawnSections,
  overlapping,
  STAGE,
  startingMap,
  toMapBody,
} from '@/modules/shows/helpers/venue-map';
import { useDrawing } from '@/modules/shows/hooks/use-drawing';
import { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import { fetchVenue, putMapBack, saveMap } from '@/modules/shows/services/shows-api';
import type { MapDrawing } from '@/modules/shows/types/helpers';
import type { VenueWithMap } from '@/modules/shows/types/services';

const SHOWN_OVERLAPS = 3;

/** Draws the map buyers choose their seats on. */
export const MapEditor = ({ venue }: { venue: VenueWithMap }) => {
  const sections = useMemo(() => drawnSections(venue.sections), [venue.sections]);
  const [first] = useState(() => startingMap(venue, sections));
  const { drawing, settled, canUndo, change, drag, keep, undo, startAgain } = useDrawing(first);
  /** As the API has it, or null while the venue has no map. */
  const [saved, setSaved] = useState(() =>
    venue.sections.some(({ placement }) => placement) ? first : null,
  );
  const [picked, setChosen] = useState(sections[0]!.id);
  // Undo can take the chosen stage away
  const chosen = picked === STAGE && !drawing.stage ? sections[0]!.id : picked;
  const saving = useAction();
  const removing = useAction();
  const saveButton = useRef<HTMLButtonElement>(null);
  const error = saving.error ?? removing.error;
  const dirty = saved ? JSON.stringify(settled) !== JSON.stringify(saved) : canUndo;
  const guard = useLeaveGuard(dirty);
  const overlaps = useMemo(() => overlapping(sections, settled), [sections, settled]);

  const save = () => {
    removing.clearError();
    return saving.run(async () => {
      await saveMap(venue.id, toMapBody(settled));
      setSaved(settled);
      keep();
    }, mapSaved(venue.name));
  };
  /** What was drawn since stays on the screen, as a change that is not saved. */
  const putBack = async (map: MapDrawing) => {
    await putMapBack(venue.id, toMapBody(map));
    setSaved(map);
  };
  const remove = (map: MapDrawing) => {
    // What is taken away is what buyers see, and somebody else may have saved that since this page was opened
    let taken = map;
    saving.clearError();
    return removing.run(
      async () => {
        const now = await fetchVenue(venue.id);
        if (now.sections.some(({ placement }) => placement)) {
          taken = startingMap(now, sections);
        }
        await saveMap(venue.id, { sections: [] });
        flushSync(() => {
          setSaved(null);
          startAgain(settled);
        });
        // The button that was pressed went away with the map
        saveButton.current?.focus();
      },
      mapTakenAway(venue, () => putBack(taken)),
    );
  };

  return (
    <section
      aria-label="Map"
      className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="min-w-0">
        <MapCanvas
          {...{ sections, drawing, settled }}
          editing={{ chosen, onChoose: setChosen, onDrag: drag, onChange: change }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-x-6">
          <TextButton disabled={!canUndo} onClick={undo}>
            <Return />
            Undo
          </TextButton>
          <TextButton onClick={() => change(arranged(sections), 'arrange')}>
            Arrange in rows
          </TextButton>
          <p className="text-[0.9375rem] text-mute">
            Drag a section to move it, or its handle to turn it.
          </p>
        </div>
      </div>
      <div className="grid gap-6">
        <MapFields {...{ sections, drawing, chosen }} onChoose={setChosen} onChange={change} />
        {/* Always there, so that a note that comes is read out */}
        <div aria-live="polite" className="contents">
          {overlaps.length > 0 && (
            <Notice tone={NOTICE_TONE.CAREFUL} title="Sections on top of each other">
              <Overlaps pairs={overlaps} />
              Buyers may press the wrong one. Drag one of them away, or press Arrange in rows.
            </Notice>
          )}
        </div>
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5">
          <Button
            ref={saveButton}
            busy={saving.busy}
            disabled={saved !== null && !dirty}
            aria-disabled={removing.busy}
            onClick={() => !removing.busy && void save()}
          >
            Save map
          </Button>
          {saved && (
            // Not switched off while it is busy: that would take the keyboard away from it
            <TextButton
              disabled={saving.busy}
              aria-disabled={removing.busy}
              onClick={() => !removing.busy && void remove(saved)}
            >
              {removing.busy ? <span aria-hidden className="spinner" /> : <Trash />}
              Remove map
            </TextButton>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={guard.asking}
        danger
        title="Leave without saving?"
        body="What you changed on this map will be lost."
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={guard.leave}
        onCancel={guard.stay}
      />
    </section>
  );
};

/** The first words of the note about them. */
const Overlaps = ({ pairs }: { pairs: [string, string][] }) => {
  if (pairs.length === 1) {
    return `${pairs[0]!.join(' and ')}. `;
  }
  return (
    <>
      <ul className="my-1">
        {pairs.slice(0, SHOWN_OVERLAPS).map((pair) => (
          <li key={pair.join(' ')}>{pair.join(' and ')}</li>
        ))}
      </ul>
      {pairs.length > SHOWN_OVERLAPS && <p>And {pairs.length - SHOWN_OVERLAPS} more.</p>}
    </>
  );
};
