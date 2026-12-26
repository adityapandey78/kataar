'use client';
import { useEffect, useState } from 'react';
import { LoadError } from '@/common/components/waiting';
import { useHeadingFocus } from '@/common/hooks/use-heading-focus';
import { rememberExplore } from '@/common/hooks/use-last-explore';
import { useViewer } from '@/common/services/auth-client';
import { BlankResults } from '@/modules/explore/components/blank-results';
import { FoundEvents } from '@/modules/explore/components/found-events';
import { HoldOrNextTicket } from '@/modules/explore/components/hold-or-next-ticket';
import { ListFooter } from '@/modules/explore/components/list-footer';
import { ListHeader } from '@/modules/explore/components/list-header';
import { ResultSummary } from '@/modules/explore/components/result-summary';
import { OtherCitiesShelf, TopShelves } from '@/modules/explore/components/shelves';
import { exploreHref } from '@/modules/explore/helpers/address';
import {
  findCityName,
  listActiveFilters,
  listHiddenActiveFilters,
} from '@/modules/explore/helpers/filters';
import {
  chooseLayout,
  isCityWithFewEvents,
  hasTopShelves,
} from '@/modules/explore/helpers/page-layout';
import { describeEventCount, describeFewEvents } from '@/modules/explore/helpers/title';
import { useExploreNavigation } from '@/modules/explore/hooks/use-explore-navigation';
import { useLatestCounts } from '@/modules/explore/hooks/use-latest-counts';
import type { ExplorePageProps } from '@/modules/explore/types/pages';
import '@/modules/explore/explore.css';

/** `answeredFilters` are those of the events on the page, and `filters` those that were pressed last. They differ while the next list is on its way. */
export const ExplorePage = ({
  filters: answeredFilters,
  query,
  results,
  shelves,
  error,
}: ExplorePageProps) => {
  const { viewer } = useViewer();
  const { filters, isSearching, openList, openHref, retry } = useExploreNavigation(answeredFilters);
  useEffect(() => rememberExplore(exploreHref(answeredFilters)), [answeredFilters]);
  const headingRef = useHeadingFocus(query, { preventScroll: true });

  const answeredCounts = results?.counts ?? null;
  const counts = useLatestCounts(answeredCounts);
  // Whoever clears the box is about to type something else, also where there is little to search
  const [hasSearched, setHasSearched] = useState(false);
  if (answeredFilters.q && !hasSearched) {
    setHasSearched(true);
  }
  // Good enough until the server says what time it is
  const [openedAt] = useState(() => Date.now());

  const isLoading = !results && !error;
  const hasFewEvents = isCityWithFewEvents(answeredFilters, answeredCounts) && !hasSearched;
  const topShelves = !hasFewEvents && shelves && hasTopShelves(shelves) ? shelves : null;
  const city = findCityName(filters.city, counts?.cities ?? []);
  const eventCount = answeredCounts?.total ?? null;
  const hasOtherCities = shelves !== null && shelves.elsewhere.length > 0;
  const describeCount = () => {
    if (!answeredCounts) {
      return null;
    }
    return hasFewEvents && city
      ? describeFewEvents(answeredCounts.total, city, hasOtherCities)
      : describeEventCount(answeredCounts, answeredFilters);
  };

  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-20 lg:px-10 lg:pt-28">
      <ListHeader
        headingRef={headingRef}
        filters={filters}
        city={city}
        counts={counts}
        now={results ? Date.parse(results.now) : openedAt}
        eventCount={isSearching ? null : eventCount}
        hasFewEvents={hasFewEvents}
        isLoading={isLoading}
        onChange={openList}
        onFollow={openHref}
      />
      <ResultSummary
        countText={describeCount()}
        hasFewEvents={hasFewEvents}
        isLoading={isLoading}
        isSearching={isSearching}
        filters={filters}
        // An empty list says itself what can be taken away
        chips={eventCount === 0 ? [] : listHiddenActiveFilters(filters)}
        onChange={openList}
      />
      {viewer && listActiveFilters(filters).length === 0 && !isLoading && <HoldOrNextTicket />}
      <div
        className="explore-results"
        aria-busy={isSearching}
        data-looking={isSearching || undefined}
      >
        {error && <LoadError onRetry={retry}>{error}</LoadError>}
        {isLoading && <BlankResults layout={chooseLayout(answeredFilters, null)} />}
        {topShelves && <TopShelves filters={answeredFilters} shelves={topShelves} />}
        {results && (
          <FoundEvents
            filters={answeredFilters}
            query={query}
            results={results}
            hasFewEvents={hasFewEvents}
            hasShelvesAbove={topShelves !== null}
            onChange={openList}
          />
        )}
        {shelves && <OtherCitiesShelf shelves={shelves} />}
      </div>
      {!isLoading && <ListFooter />}
    </div>
  );
};
