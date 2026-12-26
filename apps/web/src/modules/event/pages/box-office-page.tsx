'use client';
import { useState } from 'react';
import { EVENT_STATUS, indiaDay, PAID_BY, PERMISSION, SHOW_LIST } from '@kataar/shared';
import { DatePicker } from '@/common/components/controls';
import { Ticket } from '@/common/components/icons';
import { LongList } from '@/common/components/long-list';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NothingYet, Panel, Row, Rows, BlankRows } from '@/common/components/panel';
import { ActionLink, BackLink } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { eventDatesText } from '@/common/helpers/event-days';
import { formatPrice, plural } from '@/common/helpers/format';
import { PAID_BY_NAMES } from '@/common/helpers/order-text';
import { useAccount } from '@/common/hooks/use-account';
import { useApiList } from '@/common/hooks/use-api-list';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { allShowsQuery } from '@/common/services/sales';
import { netTakings } from '@/modules/event/helpers/box-office';
import { tillQuery } from '@/modules/event/services/box-office-api';
import type { Till } from '@/modules/event/types/services';

export const BoxOfficePage = () => {
  const { can } = useAccount();
  if (!can(PERMISSION.ORDER_READ)) {
    return <NoAccess to="the box office" />;
  }
  return (
    <Page>
      <BackLink href={ROUTE.EVENTS} className="-mt-4 mb-4">
        Events
      </BackLink>
      <PageTitle>Box office</PageTitle>
      <div className="grid items-start gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,1fr)_25rem]">
        {can(PERMISSION.SALE_OPERATE) && <EventsOnSale />}
        <TheTill />
      </div>
    </Page>
  );
};

const EventsOnSale = () => {
  const list = useApiList(allShowsQuery(SHOW_LIST.UPCOMING));
  const { pages, error, reload, next } = list;
  const [firstPage] = pages;
  const shows = pages
    .flatMap((page) => page.shows)
    .filter(({ status }) => status === EVENT_STATUS.ON_SALE);
  return (
    <Panel title="Sell tickets for">
      {(error || !firstPage) && (
        <LoadingOrError what="your events" error={error} onRetry={reload} isMain>
          <BlankRows rows={3} />
        </LoadingOrError>
      )}
      {firstPage && shows.length === 0 && !next.exists && (
        <NothingYet title="Nothing is on sale">
          An event that you put on sale can be sold here too, until it is over.
        </NothingYet>
      )}
      {firstPage && (
        <LongList list={list} shown={shows.length} what="events">
          <Rows>
            {shows.map((show) => {
              const dates = eventDatesText(show, show.venue.timezone, firstPage.now);
              return (
                <Row
                  key={show.id}
                  title={show.name}
                  detail={`${dates}, ${show.venue.name}`}
                  action={
                    <ActionLink
                      href={`${ROUTE.EVENTS}/${show.id}/box-office`}
                      aria-label={`Sell tickets for ${show.name}, ${dates}`}
                    >
                      <Ticket />
                      Sell
                    </ActionLink>
                  }
                />
              );
            })}
          </Rows>
        </LongList>
      )}
    </Panel>
  );
};

const TheTill = () => {
  const [day, setDay] = useState<string | null>(null);
  const {
    data: till,
    error,
    isPreviousData,
    reload,
  } = useApiQuery(tillQuery(day), { keepPrevious: true });
  const [today] = useState(() => indiaDay(Date.now()));
  return (
    <Panel title="The till">
      <DatePicker label="Day" value={day ?? till?.day ?? today} max={today} onChange={setDay} />
      <div
        aria-busy={isPreviousData || undefined}
        className={`mt-6 transition-opacity ${isPreviousData ? 'opacity-40' : ''}`}
      >
        {(error || !till) && (
          <LoadingOrError what="the till" error={error} onRetry={reload}>
            <BlankRows rows={2} />
          </LoadingOrError>
        )}
        {till && till.ways.length === 0 && (
          <p className="border-t border-line pt-4 text-mute">
            Nothing was sold at the box office on this day.
          </p>
        )}
        {till && till.ways.length > 0 && (
          <dl className="divide-y divide-line border-y border-line">
            {till.ways.map((takings) => (
              <TakingsRow key={`${takings.paidBy} ${takings.currency}`} takings={takings} />
            ))}
          </dl>
        )}
        <p className="mt-4 text-[0.9375rem] text-mute">
          A day in India. What Kataar was paid is not here: that is under Money.
        </p>
      </div>
    </Panel>
  );
};

const TakingsRow = ({ takings }: { takings: Till['ways'][number] }) => {
  const { paidBy, currency, tickets, returnedMinor } = takings;
  return (
    <div className="flex items-baseline justify-between gap-6 py-3.5">
      <dt>
        <span className="block text-[1.0625rem] font-bold">
          {paidBy === null ? 'Nobody said how' : PAID_BY_NAMES[paidBy]}
        </span>
        <span className="figures text-mute">
          {plural(tickets, 'ticket')} sold
          {returnedMinor > 0 && `, ${formatPrice(returnedMinor, currency)} given back`}
        </span>
      </dt>
      {paidBy !== PAID_BY.FREE && (
        <dd className="display figures shrink-0 text-[1.75rem]">
          {formatPrice(netTakings(takings), currency)}
        </dd>
      )}
    </div>
  );
};
