'use client';
import Link from 'next/link';
import { useState } from 'react';
import { EVENT_STATUS } from '@kataar/shared';
import { CapacityBar } from '@/common/components/capacity-bar';
import { People, Plus } from '@/common/components/icons';
import { Panel, Rows } from '@/common/components/panel';
import { ShowLabel } from '@/common/components/show-label';
import { ActionLink, ConfirmButton, TextButton } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { eventDatesText } from '@/common/helpers/event-days';
import { formatCount, plural } from '@/common/helpers/format';
import type { Show } from '@/common/types/services';
import { AddDatesForm } from '@/modules/shows/components/add-dates-form';
import { findComingDates } from '@/modules/shows/helpers/coming-dates';
import { putOnSaleQuestion } from '@/modules/shows/helpers/put-on-sale-text';
import { eventPutOnSale } from '@/modules/shows/helpers/show-messages';
import { useInlineEdit } from '@/modules/shows/hooks/use-inline-edit';
import type { DatesPanelProps } from '@/modules/shows/types/components';

const ROWS_AT_FIRST = 6;

export const DatesPanel = (props: DatesPanelProps) => {
  const { show, dates, now, mayChange, onPublish } = props;
  const { isOpen: isAdding, openForm, closeForm, formRef, openerRef } = useInlineEdit();
  const allDates = dates?.shows ?? [];
  const isSeries = allDates.length > 1;
  const canAddDates = mayChange && !show.isPass;
  if (!isSeries && !canAddDates) {
    return null;
  }

  const drafts = dates
    ? findComingDates(show, dates).filter(({ status }) => status === EVENT_STATUS.DRAFT)
    : [];
  return (
    <Panel
      title={isSeries ? 'Dates' : 'More dates'}
      aside={
        canAddDates &&
        !isAdding && (
          <TextButton ref={openerRef} onClick={openForm}>
            <Plus />
            Add dates
          </TextButton>
        )
      }
    >
      {!isSeries && !isAdding && (
        <p className="border-t border-line pt-4 text-mute">
          Does it take place again? Add more dates here. Each date has its own places and its own
          sales.
        </p>
      )}
      {isSeries && <DateList openShow={show} allDates={allDates} now={now} />}
      {mayChange && drafts.length > 0 && show.status !== EVENT_STATUS.DRAFT && (
        <DraftDates show={show} drafts={drafts} onPublish={onPublish} />
      )}
      {isAdding && <AddDatesForm {...props} formRef={formRef} closeForm={closeForm} />}
      {isSeries && canAddDates && !isAdding && (
        <p className="mt-4 text-[0.9375rem] text-mute">
          Selling a season pass as well? Add it as one more event in this series. It has its own
          number of places.{' '}
          <ActionLink href={`${ROUTE.NEW_EVENT}?passFor=${show.id}`}>Add a season pass</ActionLink>
        </p>
      )}
    </Panel>
  );
};

const DateList = ({
  openShow,
  allDates,
  now,
}: {
  openShow: Show;
  allDates: Show[];
  now: string;
}) => {
  const [showsAll, setShowsAll] = useState(false);
  const shownDates = showsAll ? allDates : findNearestDates(allDates, openShow.id, now);
  return (
    <>
      <Rows>
        {shownDates.map((date) => (
          <DateRow key={date.id} show={date} now={now} isOpen={date.id === openShow.id} />
        ))}
      </Rows>
      {(shownDates.length < allDates.length || showsAll) && (
        <TextButton
          aria-expanded={showsAll}
          className="mt-2"
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll ? 'Only the next dates' : `All ${plural(allDates.length, 'date')}`}
        </TextButton>
      )}
    </>
  );
};

const findNearestDates = (allDates: Show[], openShowId: string, now: string): Show[] => {
  const comingDates = allDates.filter(
    ({ startsAt, endsAt, id }) =>
      id === openShowId || Date.parse(endsAt ?? startsAt) > Date.parse(now),
  );
  const openIndex = comingDates.findIndex(({ id }) => id === openShowId);
  const firstIndex = Math.max(0, Math.min(openIndex - 1, comingDates.length - ROWS_AT_FIRST));
  return comingDates.slice(firstIndex, firstIndex + ROWS_AT_FIRST);
};

const DraftDates = ({
  show,
  drafts,
  onPublish,
}: Pick<DatesPanelProps, 'show' | 'onPublish'> & { drafts: Show[] }) => {
  const isOne = drafts.length === 1;
  return (
    <p className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-[0.625rem] bg-lifted px-4 py-2">
      <span>
        {isOne ? 'One date is' : `${formatCount(drafts.length)} dates are`} not on sale yet.
      </span>
      <ConfirmButton
        icon={<People />}
        {...putOnSaleQuestion(show.name, null, show.explore.state, drafts.length)}
        cancelLabel="Not yet"
        onConfirm={() => onPublish(drafts[0]!.id)}
        messages={eventPutOnSale(show.name, null)}
      >
        {isOne ? 'Put it on sale' : 'Put them on sale'}
      </ConfirmButton>
    </p>
  );
};

const DateRow = ({ show, now, isOpen }: { show: Show; now: string; isOpen: boolean }) => {
  const { id, name, isPass, venue, status, sold, capacity } = show;
  return (
    <li>
      <Link
        href={`${ROUTE.EVENTS}/${id}`}
        aria-current={isOpen ? 'page' : undefined}
        className={`row-link grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem] ${isOpen ? 'font-bold' : ''}`}
      >
        <span className="min-w-0">
          <span className="figures block font-bold">
            {isPass ? name : eventDatesText(show, venue.timezone, now)}
          </span>
          <span className="figures text-[0.9375rem] text-mute">
            {status === EVENT_STATUS.DRAFT
              ? `${formatCount(capacity)} places`
              : `${formatCount(sold)} of ${formatCount(capacity)} sold`}
          </span>
        </span>
        <CapacityBar show={show} maxStrokes={40} className="block h-5 max-sm:hidden" />
        <span className="text-right">
          <ShowLabel show={show} now={now} />
        </span>
      </Link>
    </li>
  );
};
