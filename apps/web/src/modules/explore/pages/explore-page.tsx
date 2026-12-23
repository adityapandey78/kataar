'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { BlankShowCard } from '@/common/components/show-card';
import { Strokes } from '@/common/components/strokes';
import { Loading, LoadError } from '@/common/components/waiting';
import { formatCount } from '@/common/helpers/format';
import { rememberExplore } from '@/common/hooks/use-last-explore';
import { useViewer } from '@/common/services/auth-client';
import { CategoryChips } from '@/modules/explore/components/category-chips';
import { FilterRow } from '@/modules/explore/components/filter-row';
import { NothingFound } from '@/modules/explore/components/nothing-found';
import { RESULT_GRID, ResultList } from '@/modules/explore/components/result-list';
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
  /** Null after an error, and while the first answer is on its way. */
  results: Results | null;
  error: string | null;
}

/** Names are not all as long as each other. */
const BLANKS = [
  ['82%', '56%'],
  ['64%', '70%'],
  ['90%', '48%'],
  ['58%', '62%'],
  ['74%', '54%'],
  ['88%', '66%'],
  ['52%', '58%'],
  ['78%', '50%'],
] as const;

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

  const loading = !results && !error;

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
      {/* The page that brings the events replaces this one, and would close an open list and lose what was typed. Categories are links and lose nothing */}
      <div inert={loading} className="contents">
        <SearchBox value={filters.q} onSearch={(q) => go({ ...filters, q }, 'replace')} />
      </div>
      <CategoryChips filters={filters} onChoose={go} />
      <div inert={loading} className="contents">
        <FilterRow filters={filters} cities={cities} onChange={go} />
      </div>
      <div className="mt-6 mb-5 flex min-h-11 flex-wrap items-center gap-x-5 lg:mt-7">
        <output className="figures font-bold">{loading ? <Strokes w="6ch" /> : countInWords(looking, results)}</output>
        {set.length > 0 && results?.total !== 0 && (
          <button type="button" onClick={clear} className="min-h-11 font-semibold text-mute underline decoration-2 underline-offset-4 hover:text-ink">
            Clear filters
          </button>
        )}
        <div inert={loading} className="ml-auto lg:hidden">
          <SortSelect value={filters.sort} onChange={(sort) => go({ ...filters, sort })} />
        </div>
      </div>
      {viewer && set.length === 0 && !loading && <Yours />}
      <div className="explore-results" aria-busy={looking} data-looking={looking || undefined}>
        {error && <LoadError onRetry={() => startLooking(() => router.refresh())}>{error}</LoadError>}
        {loading && (
          <Loading what="events" lead>
            <ul className={RESULT_GRID}>
              {BLANKS.map(([title, venue], card) => (
                <li key={card}>
                  <BlankShowCard title={title} venue={venue} />
                </li>
              ))}
            </ul>
          </Loading>
        )}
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
