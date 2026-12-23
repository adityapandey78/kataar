'use client';
import { useMemo, useState } from 'react';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Notice } from '@/common/components/notice';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { useAction } from '@/common/hooks/use-action';
import { MapCanvas } from '@/modules/shows/components/map-canvas';
import { MapFields } from '@/modules/shows/components/map-fields';
import { arranged, drawnSections, overlapping, STAGE, startingMap, toMapBody } from '@/modules/shows/helpers/venue-map';
import { useDrawing } from '@/modules/shows/hooks/use-drawing';
import { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import { saveMap, type VenueWithMap } from '@/modules/shows/services/shows-api';

const SHOWN_OVERLAPS = 3;

/** Draws the map buyers choose their seats on. */
export function MapEditor({ venue }: { venue: VenueWithMap }) {
  const sections = useMemo(() => drawnSections(venue.sections), [venue.sections]);
  const [first] = useState(() => startingMap(venue, sections));
  const { drawing, settled, canUndo, change, drag, keep, undo, startAgain } = useDrawing(first);
  /** As the API has it, or null while the venue has no map. */
  const [saved, setSaved] = useState(() => (venue.sections.some(({ placement }) => placement) ? first : null));
  const [picked, setChosen] = useState(sections[0]!.id);
  // Undo can take the chosen stage away
  const chosen = picked === STAGE && !drawing.stage ? sections[0]!.id : picked;
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const dirty = saved ? JSON.stringify(settled) !== JSON.stringify(saved) : canUndo;
  const guard = useLeaveGuard(dirty);
  const overlaps = useMemo(() => overlapping(sections, settled), [sections, settled]);

  const save = () =>
    run(async () => {
      await saveMap(venue.id, toMapBody(settled));
      setSaved(settled);
      keep();
      setDone('Saved. Buyers see this map within five minutes.');
    });
  const remove = async () => {
    await saveMap(venue.id, { sections: [] });
    setSaved(null);
    startAgain(settled);
    setDone('The map is gone. Buyers choose from a list of sections.');
  };
  const edit: typeof change = (next, what) => {
    setDone(null);
    change(next, what);
  };

  return (
    <section aria-label="Map" className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <MapCanvas {...{ sections, drawing, settled }} editing={{ chosen, onChoose: setChosen, onDrag: drag, onChange: edit }} />
        <div className="mt-2 flex flex-wrap items-center gap-x-6">
          <TextButton
            disabled={!canUndo}
            onClick={() => {
              setDone(null);
              undo();
            }}
          >
            Undo
          </TextButton>
          <TextButton onClick={() => edit(arranged(sections), 'arrange')}>Arrange in rows</TextButton>
          <p className="text-[0.9375rem] text-mute">Drag a section to move it, or its handle to turn it.</p>
        </div>
      </div>
      <div className="grid gap-6">
        <MapFields {...{ sections, drawing, chosen }} onChoose={setChosen} onChange={edit} />
        {overlaps.length > 0 && (
          <Notice>
            <p>These lie on top of each other, so buyers may press the wrong one:</p>
            <ul className="mt-1">
              {overlaps.slice(0, SHOWN_OVERLAPS).map(([one, other]) => (
                <li key={`${one} ${other}`} className="break-words">
                  {one} and {other}
                </li>
              ))}
            </ul>
            {overlaps.length > SHOWN_OVERLAPS && <p>And {overlaps.length - SHOWN_OVERLAPS} more.</p>}
          </Notice>
        )}
        {error && <Notice error>{error}</Notice>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5">
          <Button busy={busy} disabled={saved !== null && !dirty} onClick={() => void save()}>
            Save map
          </Button>
          {saved && (
            <ConfirmButton danger disabled={busy} title="Take the map away?" body="Buyers will choose from a list of sections. Nobody loses a ticket." confirmLabel="Take it away" keep="Keep the map" onConfirm={remove}>
              Remove map
            </ConfirmButton>
          )}
        </div>
        <output className="font-medium empty:hidden">{done}</output>
      </div>
      <ConfirmDialog open={guard.asking} danger title="Leave without saving?" body="What you changed on this map will be lost." confirmLabel="Leave" cancelLabel="Keep editing" onConfirm={guard.leave} onCancel={guard.stay} />
    </section>
  );
}
