'use client';
import { useSearchParams } from 'next/navigation';
import {
  GROUP_EVENTS_BY,
  PERMISSION,
  SHOW_LIST,
  SHOW_LISTS,
  SHOW_OVER_AFTER_HOURS,
  type ShowListName,
} from '@kataar/shared';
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
import { EMPTY_REASON } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useList } from '@/common/hooks/use-list';
import { allShowsQuestion } from '@/common/services/sales';

const LISTS: Readonly<
  Record<
    ShowListName,
    {
      name: string;
      empty: {
        title: string;
        line: typeof EMPTY_REASON.NOTHING_YET | typeof EMPTY_REASON.ALL_DONE;
        children: string;
      };
    }
  >
> = {
  [SHOW_LIST.UPCOMING]: {
    name: 'Coming up',
    empty: {
      title: 'Nothing coming up',
      line: EMPTY_REASON.NOTHING_YET,
      children: 'Events that are on sale stand here until they are over.',
    },
  },
  [SHOW_LIST.DRAFT]: {
    name: 'Drafts',
    empty: {
      title: 'No drafts',
      line: EMPTY_REASON.ALL_DONE,
      children: 'An event you save without putting it on sale waits here.',
    },
  },
  [SHOW_LIST.OVER]: {
    name: 'Over',
    empty: {
      title: 'Nothing is over yet',
      line: EMPTY_REASON.NOTHING_YET,
      children: `Events move here ${SHOW_OVER_AFTER_HOURS} hours after they end.`,
    },
  },
};

export const ShowsPage = () => {
  const { can } = useAccount();
  const asked = useSearchParams().get('when');
  const when = SHOW_LISTS.find((list) => list === asked) ?? SHOW_LIST.UPCOMING;
  return (
    <Page>
      <PageTitle>Events</PageTitle>
      <div className="mb-4 flex flex-wrap gap-x-6">
        <ActionLink href={ROUTE.VENUES}>
          <Pin />
          Venues
        </ActionLink>
        {can(PERMISSION.ORDER_READ) && (
          <ActionLink href={ROUTE.BOX_OFFICE}>
            <Ticket />
            Box office
          </ActionLink>
        )}
      </div>
      <Tabs
        label="Which events"
        tabs={SHOW_LISTS.map((list) => ({
          name: LISTS[list].name,
          href: list === SHOW_LIST.UPCOMING ? ROUTE.EVENTS : `${ROUTE.EVENTS}?when=${list}`,
          current: list === when,
        }))}
      />
      <ShowList key={when} when={when} />
    </Page>
  );
};

const ShowList = ({ when }: { when: ShowListName }) => {
  const { can } = useAccount();
  const list = useList(allShowsQuestion(when, { group: GROUP_EVENTS_BY.SERIES }));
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
            action={when === SHOW_LIST.UPCOMING && can(PERMISSION.CATALOG_WRITE) && <CreateEvent />}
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
                  can(PERMISSION.CATALOG_WRITE) &&
                  !show.isPass && (
                    <ActionLink
                      href={`${ROUTE.NEW_EVENT}?from=${show.id}`}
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
