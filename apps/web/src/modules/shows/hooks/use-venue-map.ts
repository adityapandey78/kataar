'use client';
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAction } from '@/common/hooks/use-action';
import { createStartingMap } from '@/modules/shows/helpers/map-arrangement';
import { toDrawnSections, toMapBody } from '@/modules/shows/helpers/venue-map';
import { mapRemoved, mapSaved } from '@/modules/shows/helpers/venue-messages';
import { useDrawing } from '@/modules/shows/hooks/use-drawing';
import { fetchVenue, putMapBack, saveMap } from '@/modules/shows/services/venues-api';
import type { MapDrawing } from '@/modules/shows/types/helpers';
import type { VenueWithMap } from '@/modules/shows/types/services';

const hasMap = (venue: VenueWithMap) => venue.sections.some(({ placement }) => placement);

export const useVenueMap = (venue: VenueWithMap) => {
  const sections = useMemo(() => toDrawnSections(venue.sections), [venue.sections]);
  const [initialMap] = useState(() => createStartingMap(venue, sections));
  const map = useDrawing(initialMap);
  const { settledDrawing, canUndo, closeStep, startAgain } = map;
  /** As the API has it, or null while the venue has no map. */
  const [savedMap, setSavedMap] = useState(() => (hasMap(venue) ? initialMap : null));
  const saving = useAction();
  const removing = useAction();
  const saveButtonRef = useRef<HTMLButtonElement>(null);

  const save = () => {
    removing.clearError();
    return saving.run(async () => {
      await saveMap(venue.id, toMapBody(settledDrawing));
      setSavedMap(settledDrawing);
      closeStep();
    }, mapSaved(venue.name));
  };

  /** What was drawn since stays on the screen, as a change that is not saved. */
  const putBack = async (removedMap: MapDrawing) => {
    await putMapBack(venue.id, toMapBody(removedMap));
    setSavedMap(removedMap);
  };
  const remove = (knownMap: MapDrawing) => {
    // What is taken away is what buyers see, and somebody else may have saved that since this page was opened
    let removedMap = knownMap;
    saving.clearError();
    return removing.run(
      async () => {
        const latestVenue = await fetchVenue(venue.id);
        if (hasMap(latestVenue)) {
          removedMap = createStartingMap(latestVenue, sections);
        }
        await saveMap(venue.id, { sections: [] });
        flushSync(() => {
          setSavedMap(null);
          startAgain(settledDrawing);
        });
        // The button that was pressed went away with the map
        saveButtonRef.current?.focus();
      },
      mapRemoved(venue, () => putBack(removedMap)),
    );
  };

  return {
    sections,
    map,
    savedMap,
    hasChanges: savedMap ? JSON.stringify(settledDrawing) !== JSON.stringify(savedMap) : canUndo,
    save,
    remove,
    isSaving: saving.busy,
    isRemoving: removing.busy,
    error: saving.error ?? removing.error,
    saveButtonRef,
  };
};
