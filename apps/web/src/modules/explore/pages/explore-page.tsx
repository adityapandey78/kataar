'use client';
import { useRouter } from 'next/navigation';
import {
  type CSSProperties,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from 'react';
import { isListOfOutings } from '@kataar/shared';
import { LeadEvent } from '@/common/components/lead-event';
import { SaveOnPoster } from '@/common/components/save-event';
import { Strokes } from '@/common/components/strokes';
import { TextButton } from '@/common/components/text-button';
import { LoadError } from '@/common/components/waiting';
import { answerPress } from '@/common/helpers/early-press';
import { leadOf } from '@/common/helpers/invitation';
import { rememberExplore } from '@/common/hooks/use-last-explore';
import { useViewer } from '@/common/services/auth-client';
import { BlankResults } from '@/modules/explore/components/blank-results';
import { CategoryDrawing } from '@/modules/explore/components/category-drawing';
import { CategoryRow } from '@/modules/explore/components/category-row';
import { FilterMenu } from '@/modules/explore/components/filter-menu';
import { LevelButtons } from '@/modules/explore/components/level-buttons';
import { ListFoot } from '@/modules/explore/components/list-foot';
import { NothingFound } from '@/modules/explore/components/nothing-found';
import { ResultList } from '@/modules/explore/components/result-list';
import { SearchBox } from '@/modules/explore/components/search-box';
import { SetChips } from '@/modules/explore/components/set-chips';
import { Elsewhere, TopShelves } from '@/modules/explore/components/shelves';
import { TitleChoice } from '@/modules/explore/components/title-choice';
import { TypeWords } from '@/modules/explore/components/type-words';
import { Yours } from '@/modules/explore/components/yours';
import { LIST_LAYOUT } from '@/modules/explore/constants/page';
import { exploreHref, readAddress } from '@/modules/explore/helpers/address';
import {
  categoryOfPage,
  cleared,
  extras,
  knownCity,
  setFilters,
} from '@/modules/explore/helpers/filters';
import { hasFilters, isSmall, viewOf } from '@/modules/explore/helpers/page';
import { aboutList, countInWords, fewInWords } from '@/modules/explore/helpers/title';
import type { Filters, Results, ShelvesAnswer } from '@/modules/explore/types';
import '@/modules/explore/explore.css';

interface Props {
  filters: Filters;
  /** What was asked of the API. More pages ask the same. */
  query: string;
  /** Null after an error, and while the first answer is on its way. */
  results: Results | null;
  /** For a page that nothing narrows but a city. It is as good without them, so nobody is told when they do not come. */
  shelves: ShelvesAnswer | null;
  error: string | null;
}

/** The address is the state: every filter is a visit to another address, answered by the server. */
export const ExplorePage = ({ filters: answered, query, results, shelves, error }: Props) => {
  const router = useRouter();
  const { viewer } = useViewer();
  const [looking, startLooking] = useTransition();
  // What was just pressed shows at once; the results follow
  const [filters, showFilters] = useOptimistic(answered);
  // An error counts nothing, and the title should not forget what can be chosen
  const [counts, setCounts] = useState(results?.counts ?? null);
  if (results?.counts && results.counts !== counts) {
    setCounts(results.counts);
  }

  // Good enough until the server says what time it is
  const [opened] = useState(() => Date.now());

  const loading = !results && !error;
  // Whoever clears the box is about to type something else, also where there is little to search
  const [searches, setSearches] = useState(false);
  if (answered.q && !searches) {
    setSearches(true);
  }
  const small = isSmall(answered, results?.counts ?? null) && !searches;

  useEffect(() => rememberExplore(exploreHref(answered)), [answered]);

  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(query);
  useEffect(() => {
    // What was pressed may be gone with the list before, and the keyboard must not go with it
    if (shown.current !== query && document.activeElement === document.body) {
      title.current?.focus({ preventScroll: true });
    }
    shown.current = query;
  }, [query]);

  const go = (next: Filters) =>
    startLooking(() => {
      showFilters(next);
      router.push(exploreHref(next), { scroll: false });
    });
  /** To another list it is a change of this page, and shows at once. */
  const follow = (href: string) => {
    const { pathname, searchParams } = new URL(href, window.location.origin);
    const next = readAddress(pathname, Object.fromEntries(searchParams));
    if (next) {
      go(next);
    } else {
      startLooking(() => router.push(href));
    }
  };
  const city = knownCity(filters.city, counts?.cities ?? []);
  const total = results?.counts?.total ?? null;
  // An empty list says itself what can be taken away
  const chips = total === 0 ? [] : extras(filters);
  const view = viewOf(answered, results?.counts ?? null);
  const byMonth = viewOf(filters, counts) === LIST_LAYOUT.MONTHS;
  const now = results ? Date.parse(results.now) : opened;
  const about = aboutList(filters, now, byMonth);
  const category = categoryOfPage(filters);
  const lead = small ? leadOf(results!.events) : undefined;
  const top =
    !small && shelves && (shelves.weekend || shelves.picked.length > 0 || shelves.fresh.length > 0)
      ? shelves
      : null;

  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-20 lg:px-10 lg:pt-28">
      {/* The page that brings the events replaces this one, and would close an open list and lose what was typed or pressed */}
      <div inert={loading} className="contents">
        {category && <CategoryDrawing key={category} category={category} waiting={loading} />}
        <TitleChoice
          heading={title}
          filters={filters}
          city={city}
          counts={counts}
          now={now}
          byMonth={byMonth}
          onlyCity={small}
          arriving={loading}
          onChange={go}
        />
        {about && (
          <p
            className={`mt-4 max-w-2xl text-lg text-mute ${loading ? 'rise' : ''}`}
            style={{ '--i': 1 } as CSSProperties}
          >
            {about}
          </p>
        )}
        {isListOfOutings(filters) && (
          <>
            <p className="mt-1 max-w-2xl text-lg text-mute">
              Each card says how hard it is. Please believe it.
            </p>
            <LevelButtons filters={filters} onChange={go} />
          </>
        )}
        <TypeWords filters={filters} counts={counts} onChange={go} />
        {!small && (
          <>
            <div className="explore-tools">
              <SearchBox
                filters={filters}
                city={city}
                onSearch={(q) => go({ ...filters, q })}
                onFollow={follow}
              />
              {hasFilters(filters, counts) && (
                <FilterMenu
                  filters={filters}
                  counts={counts}
                  total={looking ? null : total}
                  onChange={go}
                />
              )}
            </div>
            <CategoryRow filters={filters} counts={counts} onChange={go} />
          </>
        )}
      </div>
      <div className="mt-4 mb-6 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
        <output className={small ? 'max-w-2xl text-lg text-mute' : 'figures font-bold'}>
          {loading && <Strokes w="16ch" />}
          {looking && 'Looking'}
          {!looking &&
            results?.counts &&
            (small && city
              ? fewInWords(results.counts.total, city, (shelves?.elsewhere.length ?? 0) > 0)
              : countInWords(results.counts, answered))}
        </output>
        <div inert={loading} className="contents">
          {chips.length > 0 && <SetChips set={chips} onChange={go} />}
          {chips.length > 1 && (
            <TextButton ref={answerPress} onClick={() => go(cleared(filters, chips))}>
              Clear all
            </TextButton>
          )}
        </div>
      </div>
      {viewer && setFilters(filters).length === 0 && !loading && <Yours />}
      <div className="explore-results" aria-busy={looking} data-looking={looking || undefined}>
        {error && (
          <LoadError onRetry={() => startLooking(() => router.refresh())}>{error}</LoadError>
        )}
        {loading && <BlankResults view={view} />}
        {lead && (
          <div className="relative mb-12 lg:mt-10 lg:mb-20">
            <LeadEvent slug={lead.store.slug} event={lead} now={results!.now} />
            <SaveOnPoster event={lead} className="right-0" />
          </div>
        )}
        {top && <TopShelves filters={answered} shelves={top} />}
        {results?.counts && results.events.length === 0 && (
          <NothingFound
            filters={answered}
            city={knownCity(answered.city, results.counts.cities)}
            counts={results.counts}
            now={results.now}
            onChange={go}
          />
        )}
        {results && results.events.length > (lead ? 1 : 0) && (
          <section aria-labelledby="events">
            <h2
              id="events"
              className={
                top
                  ? 'mt-14 mb-5 text-2xl font-bold tracking-[-0.02em] lg:mt-24 lg:mb-7 lg:text-3xl'
                  : 'sr-only'
              }
            >
              {results.days ? 'Everything, by date' : 'Events'}
            </h2>
            <ResultList
              key={query}
              view={view}
              filters={answered}
              query={query}
              first={results}
              without={lead?.id}
            />
          </section>
        )}
        {shelves && <Elsewhere shelves={shelves} />}
      </div>
      {!loading && <ListFoot />}
    </div>
  );
};
