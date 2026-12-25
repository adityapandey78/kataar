'use client';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { DaysPill, Select } from '@/common/components/controls';
import { Empty } from '@/common/components/empty';
import { LongList } from '@/common/components/long-list';
import { NoAccessHere } from '@/common/components/no-access';
import { RowsBlank } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { TextLink } from '@/common/components/text-link';
import { Waiting } from '@/common/components/waiting';
import { DROP_LOOK, EMPTY_REASON } from '@/common/constants/looks';
import { todayIn } from '@/common/helpers/calendar';
import { zoneOf } from '@/common/helpers/wall-clock';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { useList } from '@/common/hooks/use-list';
import {
  type ActivityFilters,
  activityPath,
  KIND_OPTIONS,
  NO_FILTERS,
  readActivity,
} from '@/modules/settings/helpers/activity-filters';
import { dayHeading, whatWasDone, whoDid } from '@/modules/settings/helpers/activity-words';
import { activityQuestion, actorsQuestion } from '@/modules/settings/services/activity-api';
import type { Named } from '@/modules/settings/types/helpers';
import type { Entry } from '@/modules/settings/types/services';

const EVERYONE = { value: '', label: 'Everyone' };
const go = (filters: ActivityFilters) =>
  window.history.replaceState(null, '', activityPath(filters));

export const ActivityPage = () => {
  return useAccount().can(PERMISSION.AUDIT_READ) ? <Diary /> : <NoAccessHere to="the activity" />;
};

const Diary = () => {
  const { account } = useAccount();
  const { timezone } = account.preferences;
  const [now] = useState(() => Date.now());
  const timeZone = zoneOf(account.preferences);
  const filters = readActivity(useSearchParams());
  const { actor, kind, days } = filters;
  const { data: actors } = useAnswer(actorsQuestion);
  const list = useList(activityQuestion(filters, timeZone));
  const { pages, error, reload, outdated, next } = list;
  const entries = pages.flatMap(({ data }) => data);
  const byDay = [...Map.groupBy(entries, ({ createdAt }) => dayHeading(createdAt, timezone, now))];
  return (
    <section>
      <h2 className="sr-only">Activity</h2>
      <fieldset aria-label="Filters" className="mb-8 flex min-w-0 flex-wrap gap-2">
        <Select
          look={DROP_LOOK.PILL}
          label="Person"
          searchable
          value={actor ?? ''}
          options={[EVERYONE, ...(actors ?? [])]}
          placeholder="One person"
          onChange={(value) => go({ ...filters, actor: value || null })}
        />
        <Select
          look={DROP_LOOK.PILL}
          label="Kind"
          searchable={false}
          value={kind}
          options={KIND_OPTIONS}
          onChange={(value) => go({ ...filters, kind: value as ActivityFilters['kind'] })}
        />
        <DaysPill
          look={DROP_LOOK.PILL}
          label="Dates"
          placeholder="Any day"
          max={todayIn(timeZone)}
          value={days}
          onChange={(chosen) => go({ ...filters, days: chosen })}
        />
      </fieldset>
      {(error || pages.length === 0) && (
        <Waiting what="the activity" error={error} onRetry={reload} lead>
          <RowsBlank rows={6} />
        </Waiting>
      )}
      <LongList list={list} shown={entries.length} what="entries">
        <div
          aria-busy={outdated || undefined}
          className={`grid gap-10 transition-opacity ${outdated ? 'opacity-40' : ''}`}
        >
          {pages.length > 0 && entries.length === 0 && (
            <Empty
              line={EMPTY_REASON.NO_MATCH}
              title="Nothing like that so far"
              action={<TextButton onClick={() => go(NO_FILTERS)}>Clear filters</TextButton>}
            >
              Try another person, another kind or other dates.
            </Empty>
          )}
          {byDay.map(([day, group]) => (
            <section key={day}>
              <h3 className="mb-2 text-lg font-bold">{day}</h3>
              <ul className="divide-y divide-line border-y border-line">
                {group.map((entry) => (
                  <Line
                    key={entry.id}
                    entry={entry}
                    time={formatWhen(entry.createdAt, account.preferences).split(', ')[1]!}
                  />
                ))}
              </ul>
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

const Line = ({ entry, time }: { entry: Entry; time: string }) => {
  return (
    <li className="gap-x-6 py-3 sm:flex sm:items-baseline sm:justify-between">
      <p className="min-w-0 break-words">
        <strong>{whoDid(entry)}</strong>{' '}
        {whatWasDone(entry).map((part, i) =>
          typeof part === 'string' ? part : <Name key={i} {...part} />,
        )}
      </p>
      <time dateTime={entry.createdAt} className="figures shrink-0 text-mute">
        {time}
      </time>
    </li>
  );
};

const Name = ({ name, href }: Named) =>
  href ? <TextLink href={href}>{name}</TextLink> : <strong>{name}</strong>;
