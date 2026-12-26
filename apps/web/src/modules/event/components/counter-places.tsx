import { useMemo, useRef } from 'react';
import { Button } from '@/common/components/button';
import { Connection } from '@/common/components/connection';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { formatPrice, plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-text';
import { SeatSheet } from '@/modules/event/components/seat-sheet';
import { SectionList } from '@/modules/event/components/section-list';
import { VenueMap } from '@/modules/event/components/venue-map';
import { toBatchLists } from '@/modules/event/helpers/batches';
import type { CounterPlacesProps } from '@/modules/event/types/components';
import type { CounterPlaces as Places } from '@/modules/event/types/hooks';

export const CounterPlaces = ({ places, holdButtonRef }: CounterPlacesProps) => {
  const { event, pricedAt, live, busy, notice, seats } = places;
  const isSheetOpen = seats.openSection !== null;
  const heading = useRef<HTMLHeadingElement>(null);
  const batches = useMemo(() => toBatchLists(event, pricedAt), [event, pricedAt]);

  const handleHold = () => {
    places.forgetDigits();
    if (seats.summary.count === 0) {
      return heading.current?.focus();
    }
    void places.hold();
  };
  return (
    // The number keys count only while the keyboard is in here
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- what they do can be done with the buttons too
    <div onKeyDown={places.handleKeyDown}>
      <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
        <h2
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-bold tracking-[-0.02em] outline-none lg:text-3xl"
        >
          Who is next?
        </h2>
        <Connection live={live} />
      </div>
      {event.hasMap && !seats.isMapUnusable && <CounterMap places={places} />}
      <SectionList
        // The limit for one person is for buyers online
        event={{ ...event, maxTicketsPerPerson: null }}
        batches={batches}
        availability={seats.placesLeft}
        quantities={seats.selection.quantities}
        selection={seats.summary}
        busy={busy}
        canChoose
        isClosed={false}
        isAvailabilityKnown
        onOpenSection={seats.setOpenSectionId}
        onQuantity={places.changeQuantity}
      />
      {places.countedSectionId && (
        <p className="mt-2 text-[0.9375rem] text-faint max-lg:hidden">
          On a keyboard, type how many and press Enter.
        </p>
      )}
      {notice && !isSheetOpen && (
        <div className="mt-6">
          <Notice tone={NOTICE_TONE.FAILED} {...notice} />
        </div>
      )}
      {/* The sheet has one of its own */}
      {!isSheetOpen && (
        <CounterBar places={places} holdButtonRef={holdButtonRef} onHold={handleHold} />
      )}
      {isSheetOpen && <CounterSheet places={places} onHold={handleHold} />}
    </div>
  );
};

const CounterMap = ({ places: { event, seats, busy, toggleSeatAt } }: { places: Places }) => (
  <VenueMap
    map={seats.map}
    error={seats.mapError}
    onRetry={seats.reloadMap}
    sections={event.sections}
    isAvailabilityKnown
    canChoose={!busy}
    cannotChooseReason={null}
    reachedLimit={seats.summary.count >= event.maxTicketsPerHold ? event.maxTicketsPerHold : null}
    onToggleSeat={toggleSeatAt}
    onStandingSection={(id) =>
      document.getElementById(`section-${id}`)?.scrollIntoView({ block: 'center' })
    }
  />
);

const CounterSheet = ({
  places: { event, seats, busy, notice, live, toggleSeatAt },
  onHold,
}: {
  places: Places;
  onHold(): void;
}) =>
  seats.openSection && (
    <SeatSheet
      event={event}
      signedOut={false}
      mapError={seats.mapError}
      onRetryMap={seats.reloadMap}
      availability={seats.placesLeft}
      selection={seats.summary}
      quantities={seats.selection.quantities}
      busy={busy}
      error={notice}
      live={live}
      room={null}
      now={0}
      openSection={seats.openSection}
      onOpenSection={seats.setOpenSectionId}
      onToggleSeat={toggleSeatAt}
      onHold={onHold}
    />
  );

const CounterBar = ({
  places: { seats, busy },
  holdButtonRef,
  onHold,
}: CounterPlacesProps & { onHold(): void }) => {
  const { count, lines, totalMinor, currency } = seats.summary;
  return (
    <div className="sticky bottom-4 z-20 mt-8 rounded-xl bg-lifted p-4 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] sm:flex sm:items-center sm:gap-8 lg:pl-7">
      <div className="flex min-w-0 grow items-end justify-between gap-4 px-1">
        <output className="min-w-0">
          <span className="block font-bold">
            {count === 0 ? 'Nothing chosen yet' : plural(count, 'ticket')}
          </span>
          <span className="block truncate text-[0.9375rem] text-mute">{linesInWords(lines)}</span>
        </output>
        {count > 0 && (
          <p className="display figures shrink-0 text-[2rem]">
            {formatPrice(totalMinor, currency)}
          </p>
        )}
      </div>
      <Button
        ref={holdButtonRef}
        busy={busy}
        onClick={onHold}
        className="max-sm:mt-4 max-sm:w-full"
      >
        {count === 0 ? 'Choose places' : `Hold ${plural(count, 'ticket')}`}
      </Button>
    </div>
  );
};
