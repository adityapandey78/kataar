'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { LoadError } from '@/common/components/waiting';
import { formatCount } from '@/common/helpers/format';
import { rememberExplore } from '@/common/hooks/use-last-explore';
import { useViewer } from '@/common/services/auth-client';
import { CategoryChips } from '@/modules/explore/components/category-chips';
import { FilterRow } from '@/modules/explore/components/filter-row';
import { NothingFound } from '@/modules/explore/components/nothing-found';
import { ResultList } from '@/modules/explore/components/result-list';
import { SearchBox } from '@/modules/explore/components/search-box';
import { SortSelect } from '@/modules/explore/components/sort-select';
import { Yours } from '@/modules/explore/components/yours';
import { exploreHref, knownCity, NO_FILTERS, setFilters } from '@/modules/explore/helpers/filters';
import type { Filters, Results } from '@/modules/explore/types';
import '@/modules/explore/explore.css';

interface Props {
  filters: Filters;
  /** What was asked of the API. More pages ask the same. */
  query: string;
  results: Results | null;
  error: string | null;
}

/** The address is the state: every filter is a visit to another address, answered by the server. */
export function ExplorePage({ filters: answered, query, results, error }: Props) {
  const router = useRouter();
  const { viewer } = useViewer();
  const [looking, startLooking] = useTransition();
  // What was just pressed shows at once; the results follow
  const [filters, showFilters] = useOptimistic(answered);
  // The answer after an error has no cities, and the select should not forget them
  const [cities, setCities] = useState(results?.cities ?? []);
  if (results && results.cities.join() !== cities.join()) setCities(results.cities);

  useEffect(() => rememberExplore(exploreHref(answered)), [answered]);

  const go = (next: Filters, how: 'push' | 'replace' = 'push') =>
    startLooking(() => {
      showFilters(next);
      router[how](exploreHref(next), { scroll: false });
    });
  const set = setFilters(filters);
  const city = knownCity(filters.city, cities, results);
  const clear = () => go({ ...NO_FILTERS, sort: filters.sort });

  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-20 lg:px-10 lg:pt-28">
      <h1 className="display text-[clamp(3rem,14vw,4rem)] break-words lg:float-left lg:max-w-[calc(100%-26rem)] lg:text-[clamp(4rem,5.8vw,5.25rem)]">{city ? `What's on in ${city}` : "What's on"}</h1>
      <SearchBox value={filters.q} onSearch={(q) => go({ ...filters, q }, 'replace')} />
      <CategoryChips filters={filters} onChoose={go} />
      <FilterRow filters={filters} cities={cities} onChange={go} />
      {viewer && set.length === 0 && <Yours />}
      <div className="mt-6 mb-5 flex min-h-11 flex-wrap items-center gap-x-5 lg:mt-7">
        <output className="figures font-bold">{countInWords(looking, results)}</output>
        {set.length > 0 && results?.total !== 0 && (
          <button type="button" onClick={clear} className="min-h-11 font-semibold text-mute underline decoration-2 underline-offset-4 hover:text-ink">
            Clear filters
          </button>
        )}
        <div className="ml-auto lg:hidden">
          <SortSelect value={filters.sort} onChange={(sort) => go({ ...filters, sort })} />
        </div>
      </div>
      <div className="explore-results" aria-busy={looking} data-looking={looking || undefined}>
        {error && <LoadError onRetry={() => startLooking(() => router.refresh())}>{error}</LoadError>}
        {results && results.events.length === 0 && <NothingFound filters={filters} onChange={go} onClear={clear} />}
        {results && results.events.length > 0 && <ResultList key={query} query={query} first={results} />}
      </div>
    </div>
  );
}

function countInWords(looking: boolean, results: Results | null): string {
  if (looking) return 'Looking';
  if (!results) return '';
  if (results.total === 0) return 'No events';
  return results.total === 1 ? '1 event' : `${formatCount(results.total)} events`;
}
