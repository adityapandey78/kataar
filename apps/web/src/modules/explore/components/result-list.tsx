'use client';
import { LongList } from '@/common/components/long-list';
import { ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { useList } from '@/common/hooks/use-list';
import { DayList } from '@/modules/explore/components/day-list';
import { MonthList } from '@/modules/explore/components/month-list';
import { LIST_LAYOUT } from '@/modules/explore/constants/page';
import { dayGroups } from '@/modules/explore/helpers/days';
import type { View } from '@/modules/explore/helpers/page';
import { byWeekend } from '@/modules/explore/helpers/weekends';
import { resultsQuestion } from '@/modules/explore/services/explore-api';
import type { Filters, Results } from '@/modules/explore/types';

export const RESULT_GRID =
  'grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12';

export const ROWS = 'grid gap-x-7 gap-y-8 lg:grid-cols-2';

interface Props {
  view: View;
  filters: Filters;
  query: string;
  first: Results;
  /** This one stands above the list already. */
  without?: string;
}

/** One question's answer, by its days or in another order. Back from an event finds the pages that were opened. */
export const ResultList = ({ view, filters, query, first, without }: Props) => {
  const list = useList(resultsQuestion(query, first.now), { first });
  const { pages } = list;
  return (
    <LongList list={list} shown={onceEach(pages).length} what="events">
      <Laid
        view={view}
        filters={filters}
        pages={pages}
        isCut={new URLSearchParams(query).has('perDay')}
        now={first.now}
        without={without}
      />
    </LongList>
  );
};

/** Something may have gone on sale between two pages and pushed an event onto both. */
const onceEach = (pages: Results[]) => [
  ...new Map(pages.flatMap((page) => page.events).map((event) => [event.id, event])).values(),
];

const Laid = ({
  view,
  filters,
  pages,
  isCut,
  now,
  without,
}: Pick<Props, 'view' | 'filters' | 'without'> & {
  pages: Results[];
  isCut: boolean;
  now: string;
}) => {
  switch (view) {
    case LIST_LAYOUT.DAYS:
      return (
        <DayList filters={filters} groups={dayGroups(pages, isCut)} now={now} without={without} />
      );
    case LIST_LAYOUT.WEEKENDS:
      return (
        <DayList
          filters={filters}
          groups={byWeekend(dayGroups(pages, isCut))}
          now={now}
          without={without}
        />
      );
    case LIST_LAYOUT.MONTHS:
      return <MonthList filters={filters} groups={dayGroups(pages, isCut)} now={now} />;
    case LIST_LAYOUT.POSTERS:
      return <Grid pages={pages} now={now} className={RESULT_GRID} shape={CARD_SHAPE.STANDING} />;
    case LIST_LAYOUT.ROWS:
      return <Grid pages={pages} now={now} className={ROWS} shape={CARD_SHAPE.LYING} />;
  }
};

const Grid = ({
  pages,
  now,
  className,
  shape,
}: {
  pages: Results[];
  now: string;
  className: string;
  shape: typeof CARD_SHAPE.STANDING | typeof CARD_SHAPE.LYING;
}) => {
  return (
    <ul className={className}>
      {onceEach(pages).map((event) => (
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
};
