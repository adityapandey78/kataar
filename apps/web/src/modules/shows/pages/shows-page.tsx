'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { SHOW_LISTS, type ShowListName } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { MoreButton } from '@/common/components/more-button';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Rows } from '@/common/components/panel';
import { ShowRow } from '@/common/components/show-row';
import { Tabs } from '@/common/components/tabs';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { usePages } from '@/common/hooks/use-pages';
import { fetchShows } from '@/common/services/sales';

const LISTS: Readonly<Record<ShowListName, { name: string; empty: string }>> = {
  upcoming: { name: 'Coming up', empty: 'Nothing coming up.' },
  draft: { name: 'Drafts', empty: 'No drafts.' },
  over: { name: 'Over', empty: 'Events move here the day after they happen.' },
};

export function ShowsPage() {
  const asked = useSearchParams().get('when');
  const when = SHOW_LISTS.find((list) => list === asked) ?? 'upcoming';
  return (
    <Page>
      <PageTitle>Events</PageTitle>
      <ActionLink href="/dashboard/shows/venues" className="mb-4">
        Venues
      </ActionLink>
      <Tabs label="Which events" tabs={SHOW_LISTS.map((list) => ({ name: LISTS[list].name, href: list === 'upcoming' ? '/dashboard/shows' : `/dashboard/shows?when=${list}`, current: list === when }))} />
      <ShowList key={when} when={when} />
    </Page>
  );
}

function ShowList({ when }: { when: ShowListName }) {
  const { can } = useAccount();
  const { pages, error, reload, hasMore, more, busy, moreError } = usePages(useCallback((cursor: string | null) => fetchShows(when, { cursor }), [when]));
  if (pages.length === 0 || error) return <Waiting error={error} onRetry={reload} />;
  const now = pages[0]!.now;
  const shows = pages.flatMap((page) => page.shows);
  return (
    <>
      {shows.length === 0 && (
        <div className="border-t border-line py-10">
          <p className="text-xl">{LISTS[when].empty}</p>
          {when === 'upcoming' && can('catalog.write') && (
            <ButtonLink href="/dashboard/shows/new" className="mt-6">
              Create event
            </ButtonLink>
          )}
        </div>
      )}
      <Rows>
        {shows.map((show) => (
          <ShowRow key={show.id} show={show} now={now} />
        ))}
      </Rows>
      <MoreButton shown={hasMore} busy={busy} error={moreError} onMore={more} />
    </>
  );
}
