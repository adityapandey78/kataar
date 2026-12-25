'use client';
import { MoreButton } from '@/common/components/more-button';
import { ShowCard } from '@/common/components/show-card';
import { DayList } from '@/modules/explore/components/day-list';
import { MonthList } from '@/modules/explore/components/month-list';
import { dayGroups } from '@/modules/explore/helpers/days';
import type { View } from '@/modules/explore/helpers/page';
import { byWeekend } from '@/modules/explore/helpers/weekends';
import { useOpenedPages } from '@/modules/explore/hooks/use-opened-pages';
import type { Filters, Results } from '@/modules/explore/types';

export const RESULT_GRID = 'grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12';

export const ROWS = 'grid gap-x-7 gap-y-8 lg:grid-cols-2';

interface Props {
  view: View;
  filters: Filters;
  query: string;
  first: Results;
  /** This one stands above the list already. */
  without?: string;
}

/** One question's answer, by its days or in another order. Mount it anew for another question. */
export function ResultList({ view, filters, query, first, without }: Props) {
  const { pages, more } = useOpenedPages(query, first);
  return (
    <>
      <Laid view={view} filters={filters} pages={pages} isCut={new URLSearchParams(query).has('perDay')} now={first.now} without={without} />
      <MoreButton {...more} />
    </>
  );
}

function Laid({ view, filters, pages, isCut, now, without }: Pick<Props, 'view' | 'filters' | 'without'> & { pages: Results[]; isCut: boolean; now: string }) {
  switch (view) {
    case 'days':
      return <DayList filters={filters} groups={dayGroups(pages, isCut)} now={now} without={without} />;
    case 'weekends':
      return <DayList filters={filters} groups={byWeekend(dayGroups(pages, isCut))} now={now} without={without} />;
    case 'months':
      return <MonthList filters={filters} groups={dayGroups(pages, isCut)} now={now} />;
    case 'posters':
      return <Grid pages={pages} now={now} className={RESULT_GRID} shape="standing" />;
    case 'rows':
      return <Grid pages={pages} now={now} className={ROWS} shape="lying" />;
  }
}

function Grid({ pages, now, className, shape }: { pages: Results[]; now: string; className: string; shape: 'standing' | 'lying' }) {
  // Something may have gone on sale between two pages and pushed an event onto both
  const events = [...new Map(pages.flatMap((page) => page.events).map((event) => [event.id, event])).values()];
  return (
    <ul className={className}>
      {events.map((event) => (
        <li key={event.id} className="min-w-0">
          <ShowCard canSave shape={shape} slug={event.store.slug} event={event} now={now} storeName={event.store.name} />
        </li>
      ))}
    </ul>
  );
}
