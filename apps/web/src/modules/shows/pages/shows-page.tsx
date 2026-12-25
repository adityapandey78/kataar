'use client';
import { useSearchParams } from 'next/navigation';
import { SHOW_LISTS, SHOW_OVER_AFTER_HOURS, type ShowListName } from '@kataar/shared';
import { CreateEvent } from '@/common/components/create-event';
import { Empty } from '@/common/components/empty';
import { Copy, Pin, Ticket } from '@/common/components/icons';
import { LongList } from '@/common/components/long-list';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Rows } from '@/common/components/panel';
import { ShowRow, ShowRowsBlank } from '@/common/components/show-row';
import { Tabs } from '@/common/components/tabs';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useList } from '@/common/hooks/use-list';
import { allShowsQuestion } from '@/common/services/sales';

const LISTS: Readonly<
  Record<
    ShowListName,
    { name: string; empty: { title: string; line: 'none' | 'full'; children: string } }
  >
> = {
  upcoming: {
    name: 'Coming up',
    empty: {
      title: 'Nothing coming up',
      line: 'none',
      children: 'Events that are on sale stand here until they are over.',
    },
  },
  draft: {
    name: 'Drafts',
    empty: {
      title: 'No drafts',
      line: 'full',
      children: 'An event you save without putting it on sale waits here.',
    },
  },
  over: {
    name: 'Over',
    empty: {
      title: 'Nothing is over yet',
      line: 'none',
      children: `Events move here ${SHOW_OVER_AFTER_HOURS} hours after they end.`,
    },
  },
};

export const ShowsPage = () => {
  const { can } = useAccount();
  const asked = useSearchParams().get('when');
  const when = SHOW_LISTS.find((list) => list === asked) ?? 'upcoming';
  return (
    <Page>
      <PageTitle>Events</PageTitle>
      <div className="mb-4 flex flex-wrap gap-x-6">
        <ActionLink href="/dashboard/shows/venues">
          <Pin />
          Venues
        </ActionLink>
        {can('order.read') && (
          <ActionLink href="/dashboard/shows/box-office">
            <Ticket />
            Box office
          </ActionLink>
        )}
      </div>
      <Tabs
        label="Which events"
        tabs={SHOW_LISTS.map((list) => ({
          name: LISTS[list].name,
          href: list === 'upcoming' ? '/dashboard/shows' : `/dashboard/shows?when=${list}`,
          current: list === when,
        }))}
      />
      <ShowList key={when} when={when} />
    </Page>
  );
};

const ShowList = ({ when }: { when: ShowListName }) => {
  const { can } = useAccount();
  const list = useList(allShowsQuestion(when, { group: 'series' }));
  const { pages, error, reload } = list;
  const [first] = pages;
  const shows = pages.flatMap((page) => page.shows);
  return (
    <>
      {(error || !first) && (
        <div className={error ? 'my-6' : ''}>
          <Waiting what="your events" error={error} onRetry={reload} lead>
            <ShowRowsBlank rows={5} />
          </Waiting>
        </div>
      )}
      {first && shows.length === 0 && (
        <div className="border-t border-line pt-10">
          <Empty
            {...LISTS[when].empty}
            action={when === 'upcoming' && can('catalog.write') && <CreateEvent />}
          />
        </div>
      )}
      {first && (
        <LongList list={list} shown={shows.length} what="events">
          <Rows>
            {shows.map((show) => (
              <ShowRow
                key={show.id}
                show={show}
                now={first.now}
                action={
                  can('catalog.write') &&
                  !show.isPass && (
                    <ActionLink
                      href={`/dashboard/shows/new?from=${show.id}`}
                      aria-label={`Make a copy of ${show.name}`}
                      title="Make a copy"
                      className="size-11 shrink-0 justify-center"
                    >
                      <Copy />
                    </ActionLink>
                  )
                }
              />
            ))}
          </Rows>
        </LongList>
      )}
    </>
  );
};
