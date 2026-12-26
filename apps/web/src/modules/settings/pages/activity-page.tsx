'use client';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { LongList } from '@/common/components/long-list';
import { NoAccessHere } from '@/common/components/no-access';
import { BlankRows, Rows } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { EMPTY_REASON } from '@/common/constants/looks';
import { zoneOf } from '@/common/helpers/wall-clock';
import { useAccount } from '@/common/hooks/use-account';
import { useApiList } from '@/common/hooks/use-api-list';
import { ActivityFilterBar } from '@/modules/settings/components/activity-filter-bar';
import { ActivityRow } from '@/modules/settings/components/activity-row';
import {
  type ActivityFilters,
  activityPath,
  NO_FILTERS,
  parseActivityFilters,
} from '@/modules/settings/helpers/activity-filters';
import { formatDayHeading } from '@/modules/settings/helpers/activity-text';
import { activityQuery } from '@/modules/settings/services/activity-api';

const showFiltered = (filters: ActivityFilters) =>
  window.history.replaceState(null, '', activityPath(filters));

export const ActivityPage = () => {
  return useAccount().can(PERMISSION.AUDIT_READ) ? (
    <ActivityList />
  ) : (
    <NoAccessHere to="the activity" />
  );
};

const ActivityList = () => {
  const timeZone = zoneOf(useAccount().account.preferences);
  const [now] = useState(() => Date.now());
  const filters = parseActivityFilters(useSearchParams());
  const list = useApiList(activityQuery(filters, timeZone));
  const { pages, error, reload, isPreviousData, next } = list;
  const entries = pages.flatMap(({ data }) => data);
  const days = Map.groupBy(entries, ({ createdAt }) => formatDayHeading(createdAt, timeZone, now));
  return (
    <section>
      <h2 className="sr-only">Activity</h2>
      <ActivityFilterBar filters={filters} timeZone={timeZone} onChange={showFiltered} />
      {(error || pages.length === 0) && (
        <LoadingOrError what="the activity" error={error} onRetry={reload} isMain>
          <BlankRows rows={6} />
        </LoadingOrError>
      )}
      <LongList list={list} shown={entries.length} what="entries">
        <div
          aria-busy={isPreviousData || undefined}
          className={`grid gap-10 transition-opacity ${isPreviousData ? 'opacity-40' : ''}`}
        >
          {pages.length > 0 && entries.length === 0 && <NothingFound />}
          {[...days].map(([day, dayEntries]) => (
            <section key={day}>
              <h3 className="mb-2 text-lg font-bold">{day}</h3>
              <Rows>
                {dayEntries.map((entry) => (
                  <ActivityRow key={entry.id} entry={entry} />
                ))}
              </Rows>
            </section>
          ))}
        </div>
      </LongList>
      {pages.length > 0 && !next.exists && (
        <p className="mt-8 text-[0.9375rem] text-mute">
          Entries cannot be changed or deleted, not even by an owner.
        </p>
      )}
    </section>
  );
};

const NothingFound = () => (
  <Empty
    reason={EMPTY_REASON.NO_MATCH}
    title="Nothing like that so far"
    action={<TextButton onClick={() => showFiltered(NO_FILTERS)}>Clear filters</TextButton>}
  >
    Try another person, another kind or other dates.
  </Empty>
);
