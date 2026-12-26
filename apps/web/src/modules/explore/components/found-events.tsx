import { LeadEvent } from '@/common/components/lead-event';
import { SaveOnPoster } from '@/common/components/save-event';
import { featuredEvent } from '@/common/helpers/featured-event';
import { NothingFound } from '@/modules/explore/components/nothing-found';
import { ResultList } from '@/modules/explore/components/result-list';
import { findCityName } from '@/modules/explore/helpers/filters';
import { chooseLayout } from '@/modules/explore/helpers/page-layout';
import type { FoundEventsProps } from '@/modules/explore/types/components';

const VISIBLE_HEADING_CLASS =
  'mt-14 mb-5 text-2xl font-bold tracking-[-0.02em] lg:mt-24 lg:mb-7 lg:text-3xl';

export const FoundEvents = ({
  filters,
  query,
  results,
  hasFewEvents,
  hasShelvesAbove,
  onChange,
}: FoundEventsProps) => {
  const { events, counts, days, now } = results;
  const leadEvent = hasFewEvents ? featuredEvent(events) : undefined;
  const hasList = events.length > (leadEvent ? 1 : 0);
  return (
    <>
      {leadEvent && (
        <div className="relative mb-12 lg:mt-10 lg:mb-20">
          <LeadEvent slug={leadEvent.store.slug} event={leadEvent} now={now} />
          <SaveOnPoster event={leadEvent} className="right-0" />
        </div>
      )}
      {counts && events.length === 0 && (
        <NothingFound
          filters={filters}
          city={findCityName(filters.city, counts.cities)}
          counts={counts}
          now={now}
          onChange={onChange}
        />
      )}
      {hasList && (
        <section aria-labelledby="events">
          <h2 id="events" className={hasShelvesAbove ? VISIBLE_HEADING_CLASS : 'sr-only'}>
            {days ? 'Everything, by date' : 'Events'}
          </h2>
          <ResultList
            key={query}
            layout={chooseLayout(filters, counts)}
            filters={filters}
            query={query}
            firstPage={results}
            hiddenEventId={leadEvent?.id}
          />
        </section>
      )}
    </>
  );
};
