'use client';
import { useState } from 'react';
import { EVENT_STATUS, indiaDay, PAID_BY, PERMISSION, SHOW_LIST } from '@kataar/shared';
import { DatePicker } from '@/common/components/controls';
import { Ticket } from '@/common/components/icons';
import { LongList } from '@/common/components/long-list';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { ActionLink, BackLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { eventDays } from '@/common/helpers/event-days';
import { formatPrice, plural } from '@/common/helpers/format';
import { PAID_BY_NAMES } from '@/common/helpers/order-words';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { useList } from '@/common/hooks/use-list';
import { allShowsQuestion } from '@/common/services/sales';
import { inTill } from '@/modules/event/helpers/box-office';
import { tillQuestion } from '@/modules/event/services/box-office-api';

/** Which event to sell for, and what was taken today. */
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
        {can(PERMISSION.SALE_OPERATE) && <OnSale />}
        <TheTill />
      </div>
    </Page>
  );
};

const OnSale = () => {
  const list = useList(allShowsQuestion(SHOW_LIST.UPCOMING));
  const { pages, error, reload, next } = list;
  const [first] = pages;
  const shows = pages
    .flatMap((page) => page.shows)
    .filter(({ status }) => status === EVENT_STATUS.ON_SALE);
  return (
    <Panel title="Sell tickets for">
      {(error || !first) && (
        <Waiting what="your events" error={error} onRetry={reload} lead>
          <RowsBlank rows={3} />
        </Waiting>
      )}
      {first && shows.length === 0 && !next.exists && (
        <NothingYet title="Nothing is on sale">
          An event that you put on sale can be sold here too, until it is over.
        </NothingYet>
      )}
      {first && (
        <LongList list={list} shown={shows.length} what="events">
          <Rows>
            {shows.map((show) => (
              <Row
                key={show.id}
                title={show.name}
                detail={`${eventDays(show, show.venue.timezone, first.now)}, ${show.venue.name}`}
                action={
                  <ActionLink
                    href={`${ROUTE.EVENTS}/${show.id}/box-office`}
                    aria-label={`Sell tickets for ${show.name}, ${eventDays(show, show.venue.timezone, first.now)}`}
                  >
                    <Ticket />
                    Sell
                  </ActionLink>
                }
              />
            ))}
          </Rows>
        </LongList>
      )}
    </Panel>
  );
};

const TheTill = () => {
  const [day, setDay] = useState<string | null>(null);
  const { data: till, error, outdated, reload } = useAnswer(tillQuestion(day), { keep: true });
  const [today] = useState(() => indiaDay(Date.now()));
  return (
    <Panel title="The till">
      <DatePicker label="Day" value={day ?? till?.day ?? today} max={today} onChange={setDay} />
      <div
        aria-busy={outdated || undefined}
        className={`mt-6 transition-opacity ${outdated ? 'opacity-40' : ''}`}
      >
        {(error || !till) && (
          <Waiting what="the till" error={error} onRetry={reload}>
            <RowsBlank rows={2} />
          </Waiting>
        )}
        {till && till.ways.length === 0 && (
          <p className="border-t border-line pt-4 text-mute">
            Nothing was sold at the box office on this day.
          </p>
        )}
        {till && till.ways.length > 0 && (
          <dl className="divide-y divide-line border-y border-line">
            {till.ways.map((way) => (
              <div
                key={`${way.paidBy} ${way.currency}`}
                className="flex items-baseline justify-between gap-6 py-3.5"
              >
                <dt>
                  <span className="block text-[1.0625rem] font-bold">
                    {way.paidBy === null ? 'Nobody said how' : PAID_BY_NAMES[way.paidBy]}
                  </span>
                  <span className="figures text-mute">
                    {plural(way.tickets, 'ticket')} sold
                    {way.returnedMinor > 0 &&
                      `, ${formatPrice(way.returnedMinor, way.currency)} given back`}
                  </span>
                </dt>
                {way.paidBy !== PAID_BY.FREE && (
                  <dd className="display figures shrink-0 text-[1.75rem]">
                    {formatPrice(inTill(way), way.currency)}
                  </dd>
                )}
              </div>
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
