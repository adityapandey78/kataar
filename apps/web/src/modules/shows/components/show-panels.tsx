import { useState } from 'react';
import {
  DATE_SCOPE,
  LISTING_POINT,
  type ListingPoint,
  PERMISSION,
  WAITING_STEP,
} from '@kataar/shared';
import { Panel } from '@/common/components/panel';
import { ROUTE } from '@/common/constants/routes';
import { SHOW_STATE } from '@/common/constants/show-state';
import { formatCount, formatDay } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { BatchesPanel } from '@/modules/shows/components/batches-panel';
import { CancelEvent, RefundsUnderway } from '@/modules/shows/components/cancel-event';
import { DatePanel } from '@/modules/shows/components/date-panel';
import { DatesPanel } from '@/modules/shows/components/dates-panel';
import { ExplorePanel } from '@/modules/shows/components/explore-panel';
import { ListingCheck } from '@/modules/shows/components/listing-check';
import { OpeningAndWaitingRoom } from '@/modules/shows/components/opening-and-waiting-room';
import { SectionLines } from '@/modules/shows/components/section-sales';
import { ShowDetailPanels } from '@/modules/shows/components/show-detail-panels';
import { ShowOrdersPanel } from '@/modules/shows/components/show-orders-panel';
import { endSaved, rulesSaved } from '@/modules/shows/helpers/detail-messages';
import { createCardFromSales } from '@/modules/shows/helpers/listing-card';
import { createListingFromSales, toEndsAt } from '@/modules/shows/helpers/listing-check';
import { useShowStatus } from '@/modules/shows/hooks/use-show-data';
import {
  addDates,
  changeBatches,
  changeExplore,
  fetchCancellation,
  moveShow,
  publishShow,
  saveAllAges,
  saveEnd,
} from '@/modules/shows/services/shows-api';
import type { FixTarget, ShowPanelsProps } from '@/modules/shows/types/components';

export const ShowPanels = (props: ShowPanelsProps) => {
  const { sales, data } = props;
  const { show } = sales;
  const { account, can } = useAccount();
  const { hourCycle } = account.preferences;
  const { state, isDraft, isSelling, isStopped, hasBegun, mayChange, mayMove } =
    useShowStatus(sales);
  const [openRequestCounts, setOpenRequestCounts] = useState<Partial<Record<ListingPoint, number>>>(
    {},
  );
  const requestOpen = (point: ListingPoint) =>
    setOpenRequestCounts((counts) => ({ ...counts, [point]: (counts[point] ?? 0) + 1 }));
  const isBuyable = isSelling && state !== SHOW_STATE.CLOSED && state !== SHOW_STATE.STARTED;
  return (
    <>
      {state === SHOW_STATE.CANCELLED && <RefundsUnderway eventId={show.id} />}
      {isSelling && <OpeningAndWaitingRoom {...props} />}
      {mayMove && <MoveDatePanel {...props} />}
      <SectionsPanel sales={sales} isSelling={isSelling} />
      <BatchesPanel
        sales={sales}
        mayChange={isSelling && mayChange}
        hourCycle={hourCycle}
        onSave={(ticketType, batchesWhenOpened, batches) =>
          changeBatches(show.id, ticketType, batchesWhenOpened, batches).finally(data.reloadAll)
        }
      />
      {state !== SHOW_STATE.OVER && data.dates !== undefined && (
        <DatesPanel
          show={show}
          doorsAt={sales.doorsAt}
          dates={data.dates}
          now={sales.now}
          mayChange={mayChange && !isStopped}
          hourCycle={hourCycle}
          onAdd={(newDates) => addDates(show.id, newDates).then(data.reloadAll)}
          onPublish={(draftId) =>
            publishShow(draftId, undefined, DATE_SCOPE.ALL_COMING).then(data.reloadAll)
          }
        />
      )}
      {mayChange && !hasBegun && (
        <ShowListingCheck {...props} isDraft={isDraft} onOpenRequest={requestOpen} />
      )}
      {isBuyable && !show.isPass && <ShowExplorePanel {...props} hasBegun={hasBegun} />}
      <ShowDetailPanels {...props} openRequestCounts={openRequestCounts} />
      {!isDraft && can(PERMISSION.ORDER_READ) && (
        <ShowOrdersPanel eventId={show.id} {...data.orders} />
      )}
      {isSelling && <CancelEvent show={show} onChanged={data.reloadAll} />}
    </>
  );
};

const MoveDatePanel = ({ sales, data: { reloadAll } }: ShowPanelsProps) => {
  const { show, batches, doorsAt, endIsGuess, now } = sales;
  const { hourCycle } = useAccount().account.preferences;
  const hasTimedBatches = batches.some(({ opensAt, endsAt }) =>
    [opensAt, endsAt].some((time) => time !== null && time > now),
  );
  return (
    <DatePanel
      name={show.name}
      times={{ ...show, doorsAt, endIsGuess }}
      timezone={show.venue.timezone}
      now={Date.parse(now)}
      hourCycle={hourCycle}
      keepsBatches={hasTimedBatches}
      onAsk={() => fetchCancellation(show.id)}
      onMove={(newDate) => moveShow(show.id, show, newDate).finally(reloadAll)}
    />
  );
};

const SectionsPanel = ({
  sales: { sections, waiting, show },
  isSelling,
}: Pick<ShowPanelsProps, 'sales'> & { isSelling: boolean }) => {
  const isFull = isSelling && show.available === 0;
  return (
    <Panel title="By section">
      <SectionLines sections={sections} />
      {(waiting > 0 || isFull) && (
        <p className="mt-4 text-mute">
          {waiting > 0 ? `At least ${formatCount(waiting)}` : `Fewer than ${WAITING_STEP}`} people
          wait for places.
        </p>
      )}
    </Panel>
  );
};

const ShowListingCheck = ({
  sales,
  data: { seriesScope, upcomingDates, reloadAll },
  isDraft,
  onOpenRequest,
}: ShowPanelsProps & { isDraft: boolean; onOpenRequest(point: ListingPoint): void }) => {
  const { hourCycle } = useAccount().account.preferences;
  const { show, place, now } = sales;
  const listing = createListingFromSales(sales);
  const getFixTarget = (point: ListingPoint): FixTarget => {
    if (point === LISTING_POINT.ADDRESS) {
      return { href: `${ROUTE.VENUES}/${place.venueId}` };
    }
    if (isDraft) {
      return { href: `${ROUTE.EVENTS}/${show.id}/edit` };
    }
    return { press: () => onOpenRequest(point) };
  };
  /** Null: our guess is right. */
  const saveEndTime = (time: string | null) => {
    const endsAt = time === null ? show.endsAt! : toEndsAt(listing.times, time, listing.timezone);
    return seriesScope.ask((scope) => saveEnd(show.id, show, endsAt, scope)).finally(reloadAll);
  };
  return (
    <ListingCheck
      listing={listing}
      card={createCardFromSales(sales, upcomingDates)}
      now={now}
      hourCycle={hourCycle}
      getFixTarget={getFixTarget}
      isFinal={!isDraft}
      onEnd={saveEndTime}
      onAllAges={() => seriesScope.ask((scope) => saveAllAges(show.id, scope)).finally(reloadAll)}
      messages={{ end: endSaved(show.name), allAges: rulesSaved(show.name) }}
    />
  );
};

const ShowExplorePanel = ({
  sales,
  data: { place, seriesScope, reloadAll },
  hasBegun,
}: ShowPanelsProps & { hasBegun: boolean }) => {
  const { can } = useAccount();
  const { show, fromExplore } = sales;
  return (
    <ExplorePanel
      name={show.name}
      event={sales}
      explore={show.explore}
      place={place}
      starts={hasBegun ? null : formatDay(show.startsAt, show.venue.timezone)}
      sold={show.sold}
      fromExplore={fromExplore}
      mayChange={can(PERMISSION.CATALOG_WRITE)}
      onSave={(onExplore) =>
        seriesScope.ask((scope) => changeExplore(show.id, onExplore, scope)).then(reloadAll)
      }
    />
  );
};
