'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { BlankShowCard } from '@/common/components/show-card';
import { Strokes } from '@/common/components/strokes';
import { TextButton } from '@/common/components/text-button';
import { Loading, LoadError } from '@/common/components/waiting';
import { rememberExplore } from '@/common/hooks/use-last-explore';
import { useViewer } from '@/common/services/auth-client';
import { CategoryRow } from '@/modules/explore/components/category-row';
import { FilterMenu } from '@/modules/explore/components/filter-menu';
import { NothingFound } from '@/modules/explore/components/nothing-found';
import { RESULT_GRID, ResultList } from '@/modules/explore/components/result-list';
import { SearchBox } from '@/modules/explore/components/search-box';
import { SetChips } from '@/modules/explore/components/set-chips';
import { TitleChoice } from '@/modules/explore/components/title-choice';
import { Yours } from '@/modules/explore/components/yours';
import { exploreHref, readAddress } from '@/modules/explore/helpers/address';
import { extras, knownCity, NO_FILTERS, setFilters } from '@/modules/explore/helpers/filters';
import { aboutList, countInWords } from '@/modules/explore/helpers/title';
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
  // An error counts nothing, and the title should not forget what can be chosen
  const [counts, setCounts] = useState(results?.counts ?? null);
  if (results?.counts && results.counts !== counts) setCounts(results.counts);

  const loading = !results && !error;

  useEffect(() => rememberExplore(exploreHref(answered)), [answered]);

  const go = (next: Filters) =>
    startLooking(() => {
      showFilters(next);
      router.push(exploreHref(next), { scroll: false });
    });
  /** To another list it is a change of this page, and shows at once. */
  const follow = (href: string) => {
    const { pathname, searchParams } = new URL(href, window.location.origin);
    const next = readAddress(pathname, Object.fromEntries(searchParams));
    if (next) go(next);
    else startLooking(() => router.push(href));
  };
  const city = knownCity(filters.city, counts?.cities ?? []);
  const total = results?.counts?.total ?? null;
  // An empty list says itself what can be taken away
  const chips = total === 0 ? [] : extras(filters);
  const about = aboutList(filters, results ? Date.parse(results.now) : undefined);

  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-20 lg:px-10 lg:pt-28">
      {/* The page that brings the events replaces this one, and would close an open list and lose what was typed */}
      <div inert={loading} className="contents">
        <TitleChoice filters={filters} city={city} counts={counts} onChange={go} />
        {about && <p className="mt-4 max-w-2xl text-lg text-mute">{about}</p>}
        <div className="explore-tools">
          <SearchBox filters={filters} city={city} onSearch={(q) => go({ ...filters, q })} onFollow={follow} />
          <FilterMenu filters={filters} total={looking ? null : total} onChange={go} />
        </div>
        <CategoryRow filters={filters} counts={counts} onChange={go} />
      </div>
      <div className="mt-4 mb-6 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
        <output className="figures font-bold">
          {loading && <Strokes w="16ch" />}
          {looking && 'Looking'}
          {!looking && results?.counts && countInWords(results.counts, answered)}
        </output>
        {chips.length > 0 && <SetChips set={chips} onChange={go} />}
        {chips.length > 1 && <TextButton onClick={() => go({ ...filters, price: NO_FILTERS.price, sort: NO_FILTERS.sort })}>Clear all</TextButton>}
      </div>
      {viewer && setFilters(filters).length === 0 && !loading && <Yours />}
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
        {results?.counts && results.events.length === 0 && (
          <NothingFound filters={answered} city={knownCity(answered.city, results.counts.cities)} counts={results.counts} now={results.now} onChange={go} />
        )}
        {results && results.events.length > 0 && <ResultList key={query} query={query} first={results} />}
      </div>
    </div>
  );
}
