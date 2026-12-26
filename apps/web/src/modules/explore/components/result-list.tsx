'use client';
import { LongList } from '@/common/components/long-list';
import { ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { useApiList } from '@/common/hooks/use-api-list';
import { DayList } from '@/modules/explore/components/day-list';
import { MonthList } from '@/modules/explore/components/month-list';
import { LIST_LAYOUT, POSTER_GRID_CLASS, ROW_GRID_CLASS } from '@/modules/explore/constants/page';
import { groupByDay } from '@/modules/explore/helpers/days';
import { mergeWeekends } from '@/modules/explore/helpers/weekends';
import { resultsQuery } from '@/modules/explore/services/explore-api';
import type {
  EventGridProps,
  LoadedPagesProps,
  ResultListProps,
} from '@/modules/explore/types/components';
import type { Results } from '@/modules/explore/types/explore';

export const ResultList = ({
  layout,
  filters,
  query,
  firstPage,
  hiddenEventId,
}: ResultListProps) => {
  const list = useApiList(resultsQuery(query, firstPage.now), { firstPage });
  const { pages } = list;
  return (
    <LongList list={list} shown={listUniqueEvents(pages).length} what="events">
      <LoadedPages
        layout={layout}
        filters={filters}
        pages={pages}
        hasDayLimit={new URLSearchParams(query).has('perDay')}
        now={firstPage.now}
        hiddenEventId={hiddenEventId}
      />
    </LongList>
  );
};

/** Something may have gone on sale between two pages and pushed an event onto both. */
const listUniqueEvents = (pages: Results[]) => {
  const events = pages.flatMap((page) => page.events);
  return [...new Map(events.map((event) => [event.id, event])).values()];
};

const LoadedPages = ({
  layout,
  filters,
  pages,
  hasDayLimit,
  now,
  hiddenEventId,
}: LoadedPagesProps) => {
  switch (layout) {
    case LIST_LAYOUT.DAYS:
      return (
        <DayList
          filters={filters}
          groups={groupByDay(pages, hasDayLimit)}
          now={now}
          hiddenEventId={hiddenEventId}
        />
      );
    case LIST_LAYOUT.WEEKENDS:
      return (
        <DayList
          filters={filters}
          groups={mergeWeekends(groupByDay(pages, hasDayLimit))}
          now={now}
          hiddenEventId={hiddenEventId}
        />
      );
    case LIST_LAYOUT.MONTHS:
      return <MonthList filters={filters} groups={groupByDay(pages, hasDayLimit)} now={now} />;
    case LIST_LAYOUT.POSTERS:
      return (
        <EventGrid
          pages={pages}
          now={now}
          className={POSTER_GRID_CLASS}
          shape={CARD_SHAPE.STANDING}
        />
      );
    case LIST_LAYOUT.ROWS:
      return (
        <EventGrid pages={pages} now={now} className={ROW_GRID_CLASS} shape={CARD_SHAPE.LYING} />
      );
  }
};

const EventGrid = ({ pages, now, className, shape }: EventGridProps) => (
  <ul className={className}>
    {listUniqueEvents(pages).map((event) => (
      <li key={event.id} className="min-w-0">
        <ShowCard
          canSave
          shape={shape}
          slug={event.store.slug}
          event={event}
          now={now}
          storeName={event.store.name}
        />
      </li>
    ))}
  </ul>
);
