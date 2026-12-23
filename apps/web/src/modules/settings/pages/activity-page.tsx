'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { NOT_SALES } from '@kataar/shared';
import { Select } from '@/common/components/controls';
import { Empty } from '@/common/components/empty';
import { NoAccessHere } from '@/common/components/no-access';
import { MoreButton } from '@/common/components/more-button';
import { RowsBlank } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { TextLink } from '@/common/components/text-link';
import { Waiting } from '@/common/components/waiting';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { usePages } from '@/common/hooks/use-pages';
import { type ActivityFilters, activityPath, KIND_OPTIONS, readActivity } from '@/modules/settings/helpers/activity-filters';
import { dayHeading, type Named, whatWasDone, whoDid } from '@/modules/settings/helpers/activity-words';
import { type Entry, fetchActivity, fetchActors } from '@/modules/settings/services/activity-api';

const EVERYONE = { value: '', label: 'Everyone' };
const go = (filters: ActivityFilters) => window.history.replaceState(null, '', activityPath(filters));

export function ActivityPage() {
  return useAccount().can('audit.read') ? <Diary /> : <NoAccessHere to="the activity" />;
}

function Diary() {
  const { account } = useAccount();
  const { timezone } = account.preferences;
  const [now] = useState(() => Date.now());
  const { actor, kind } = readActivity(useSearchParams());
  const { data: actors } = useLoaded(fetchActors);
  const { pages, error, reload, outdated, hasMore, more, busy, moreError } = usePages(useCallback((cursor: string | null) => fetchActivity({ actor, kind }, cursor), [actor, kind]));
  const entries = pages.flatMap(({ data }) => data);
  const days = [...Map.groupBy(entries, ({ createdAt }) => dayHeading(createdAt, timezone, now))];
  return (
    <section>
      <h2 className="sr-only">Activity</h2>
      <fieldset aria-label="Filters" className="mb-8 flex min-w-0 flex-wrap gap-2">
        <Select look="pill" label="Person" searchable value={actor ?? ''} options={[EVERYONE, ...(actors ?? [])]} placeholder="One person" onChange={(value) => go({ actor: value || null, kind })} />
        <Select look="pill" label="Kind" searchable={false} value={kind} options={KIND_OPTIONS} onChange={(value) => go({ actor, kind: value as ActivityFilters['kind'] })} />
      </fieldset>
      {(error || pages.length === 0) && (
        <Waiting what="the activity" error={error} onRetry={reload} lead>
          <RowsBlank rows={6} />
        </Waiting>
      )}
      <div aria-busy={outdated || undefined} className={`grid gap-10 transition-opacity ${outdated ? 'opacity-40' : ''}`}>
        {pages.length > 0 && entries.length === 0 && (
          <Empty line="gap" title="Nothing like that so far" action={<TextButton onClick={() => go({ actor: null, kind: NOT_SALES })}>Clear filters</TextButton>}>
            Try another person or another kind.
          </Empty>
        )}
        {days.map(([day, group]) => (
          <section key={day}>
            <h3 className="mb-2 text-lg font-bold">{day}</h3>
            <ul className="divide-y divide-line border-y border-line">
              {group.map((entry) => (
                <Line key={entry.id} entry={entry} time={formatWhen(entry.createdAt, account.preferences).split(', ')[1]!} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <MoreButton shown={hasMore} busy={busy} error={moreError} onMore={more} />
      {pages.length > 0 && !hasMore && <p className="mt-8 text-[0.9375rem] text-mute">Entries cannot be changed or deleted, not even by an owner.</p>}
    </section>
  );
}

function Line({ entry, time }: { entry: Entry; time: string }) {
  return (
    <li className="gap-x-6 py-3 sm:flex sm:items-baseline sm:justify-between">
      <p className="min-w-0 break-words">
        <strong>{whoDid(entry)}</strong> {whatWasDone(entry).map((part, i) => (typeof part === 'string' ? part : <Name key={i} {...part} />))}
      </p>
      <time dateTime={entry.createdAt} className="figures shrink-0 text-mute">
        {time}
      </time>
    </li>
  );
}

const Name = ({ name, href }: Named) => (href ? <TextLink href={href}>{name}</TextLink> : <strong>{name}</strong>);
