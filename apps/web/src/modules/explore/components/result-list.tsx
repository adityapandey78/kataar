'use client';
import { MoreButton } from '@/common/components/more-button';
import { ShowCard } from '@/common/components/show-card';
import { DayList } from '@/modules/explore/components/day-list';
import { dayGroups } from '@/modules/explore/helpers/days';
import { useOpenedPages } from '@/modules/explore/hooks/use-opened-pages';
import type { Filters, Results } from '@/modules/explore/types';

export const RESULT_GRID = 'grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12';

interface Props {
  filters: Filters;
  query: string;
  first: Results;
  /** This one stands above the list already. */
  without?: string;
}

/** One question's answer, by its days or in another order. Mount it anew for another question. */
export function ResultList({ filters, query, first, without }: Props) {
  const { pages, more } = useOpenedPages(query, first);
  return (
    <>
      {first.days ? <DayList filters={filters} groups={dayGroups(pages, new URLSearchParams(query).has('perDay'))} now={first.now} without={without} /> : <Grid pages={pages} now={first.now} />}
      <MoreButton {...more} />
    </>
  );
}

function Grid({ pages, now }: { pages: Results[]; now: string }) {
  // Something may have gone on sale between two pages and pushed an event onto both
  const events = [...new Map(pages.flatMap((page) => page.events).map((event) => [event.id, event])).values()];
  return (
    <ul className={RESULT_GRID}>
      {events.map((event) => (
        <li key={event.id} className="min-w-0">
          <ShowCard canSave slug={event.store.slug} event={event} now={now} storeName={event.store.name} />
        </li>
      ))}
    </ul>
  );
}
