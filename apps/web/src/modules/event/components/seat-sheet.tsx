'use client';

import { type CSSProperties, useEffect, useRef } from 'react';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { LoadingOrError } from '@/common/components/waiting';
import { BUTTON_SIZE, LOADER_BOX, NOTICE_TONE } from '@/common/constants/looks';
import { formatPrice, plural } from '@/common/helpers/format';
import { priceColours } from '@/common/helpers/price-colours';
import type { EventSection } from '@/common/types/event';
import { SeatGrid } from '@/modules/event/components/seat-grid';
import { SelectionBar } from '@/modules/event/components/selection-bar';
import { formatReachedLimit } from '@/modules/event/helpers/selection';
import type { SeatSheetProps } from '@/modules/event/types/components';

export const SeatSheet = (props: SeatSheetProps) => {
  const {
    event,
    mapError,
    onRetryMap,
    openSection,
    availability,
    selection,
    busy,
    error,
    live,
    onOpenSection,
    onToggleSeat,
  } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const section = event.sections.find((candidate) => candidate.id === openSection.id);
  const isAtLimit = selection.count >= event.maxTicketsPerHold;

  // showModal gives the focus trap, Escape and the inert page behind for free
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  if (!section) {
    return null;
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="sheet-title"
      style={
        event.hasMap
          ? ({
              '--seat': priceColours(event.sections)[section.id],
              '--seat-ink': '#1a1420',
            } as CSSProperties)
          : undefined
      }
      onCancel={(cancelled) => {
        cancelled.preventDefault();
        onOpenSection(null);
      }}
      className="sheet fixed inset-x-0 top-auto bottom-0 m-0 mx-auto flex h-[94dvh] max-h-none w-full max-w-[90rem] flex-col overflow-hidden rounded-t-2xl bg-raised text-ink shadow-[inset_0_1px_0_rgb(255_255_255/.22)]"
    >
      <SheetHeader
        section={section}
        left={availability[openSection.id]?.left ?? null}
        live={live}
        hasChosen={selection.count > 0}
        onClose={() => onOpenSection(null)}
      />
      {/* A new section is a new grid: scroll position and focus start over */}
      {openSection.rows ? (
        <SeatGrid
          key={openSection.id}
          rows={openSection.rows}
          section={openSection}
          sectionName={section.name}
          isAtLimit={isAtLimit}
          onToggle={onToggleSeat}
        />
      ) : (
        <div className="relative min-h-0 grow border-t border-line bg-[#0d0b0f] px-5 py-6 lg:px-10">
          <LoadingOrError
            what="the seats"
            error={mapError}
            onRetry={onRetryMap}
            box={LOADER_BOX.DARK}
          />
        </div>
      )}
      <footer className="px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:px-10 lg:pb-7">
        {error && (
          <div className="mb-3 px-2">
            <Notice tone={NOTICE_TONE.FAILED} {...error} />
          </div>
        )}
        <output className="block px-2 text-[0.9375rem] font-semibold text-ink">
          {isAtLimit && (
            <span className="mb-3 block">
              {formatReachedLimit(
                event.maxTicketsPerHold,
                Object.values(props.quantities).some((quantity) => quantity > 0),
              )}
            </span>
          )}
        </output>
        <SelectionBar
          selection={selection}
          signedOut={props.signedOut}
          busy={busy}
          onHold={props.onHold}
          room={props.room}
          now={props.now}
        />
      </footer>
    </dialog>
  );
};

const SheetHeader = ({
  section,
  left,
  live,
  hasChosen,
  onClose,
}: {
  section: EventSection;
  left: number | null;
  live: boolean | null;
  hasChosen: boolean;
  onClose(): void;
}) => (
  <header className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 lg:px-10 lg:pt-8">
    <div className="min-w-0 lg:flex lg:items-baseline lg:gap-8">
      <h2 id="sheet-title" className="display text-[2rem] lg:text-5xl">
        {section.name}
      </h2>
      <p className="figures mt-1.5 text-mute">
        {formatPrice(section.priceMinor, section.currency)} each
        {live && left !== null && `, ${plural(left, 'seat')} left`}
        {live === false && <span className="font-semibold text-alert">, reconnecting</span>}
      </p>
    </div>
    <Button size={BUTTON_SIZE.SMALL} onClick={onClose}>
      {hasChosen ? 'Done' : 'Close'}
    </Button>
  </header>
);
