'use client';
import Link from 'next/link';
import { useState } from 'react';
import { EVENT_STATUS, type HourCycle } from '@kataar/shared';
import { HouseLine } from '@/common/components/house-line';
import { People, Plus } from '@/common/components/icons';
import { Panel, Rows } from '@/common/components/panel';
import { ShowLabel } from '@/common/components/show-label';
import { ActionLink, ConfirmButton, TextButton } from '@/common/components/text-button';
import { weekday } from '@/common/helpers/calendar';
import { eventDays } from '@/common/helpers/event-days';
import { formatCount, plural } from '@/common/helpers/format';
import { wallClock } from '@/common/helpers/wall-clock';
import { useAction } from '@/common/hooks/use-action';
import type { Show } from '@/common/services/sales';
import { SaveOrCancel } from '@/modules/shows/components/in-place';
import { SeriesFields } from '@/modules/shows/components/series-fields';
import { putOnSale } from '@/modules/shows/constants/put-on-sale';
import { comingDates, type Dates } from '@/modules/shows/helpers/dates';
import { isEmpty, only } from '@/modules/shows/helpers/event-form';
import { dateLike, type DateTimes } from '@/modules/shows/helpers/form-times';
import { datesAdded, onSale } from '@/modules/shows/helpers/says';
import {
  type DatesForm,
  datesErrors,
  datesOf,
  momentOf,
  NO_DATES,
} from '@/modules/shows/helpers/series-form';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

/** The next ones and the one that is open. The others are one press away. */
const ROWS_AT_FIRST = 6;

interface Props {
  /** The date whose page it is. */
  show: Show;
  doorsAt: string | null;
  /** Null for an event with one date, and until they are here. */
  dates: Dates | null;
  now: string;
  mayChange: boolean;
  hourCycle: HourCycle;
  onAdd(dates: DateTimes[]): Promise<unknown>;
  /** Puts every draft among the coming dates on sale. */
  onPublish(draftId: string): Promise<unknown>;
}

/** The dates of an event, each with its own sales, and the way to more of them. */
export const DatesPanel = ({
  show,
  doorsAt,
  dates,
  now,
  mayChange,
  hourCycle,
  onAdd,
  onPublish,
}: Props) => {
  const [adding, setAdding] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const { form, opener } = useInPlace(adding);
  const all = dates?.shows ?? [];
  const isSeries = all.length > 1;
  const drafts = dates
    ? comingDates(show, dates).filter(({ status }) => status === EVENT_STATUS.DRAFT)
    : [];
  const [draft] = drafts;
  if (!isSeries && (show.isPass || !mayChange)) {
    return null;
  }

  const coming = all.filter(
    ({ startsAt, endsAt, id }) =>
      id === show.id || Date.parse(endsAt ?? startsAt) > Date.parse(now),
  );
  const at = coming.findIndex(({ id }) => id === show.id);
  const from = Math.max(0, Math.min(at - 1, coming.length - ROWS_AT_FIRST));
  const shown = showsAll ? all : coming.slice(from, from + ROWS_AT_FIRST);
  return (
    <Panel
      title={isSeries ? 'Dates' : 'More dates'}
      aside={
        mayChange &&
        !show.isPass &&
        !adding && (
          <TextButton ref={opener} onClick={() => setAdding(true)}>
            <Plus />
            Add dates
          </TextButton>
        )
      }
    >
      {!isSeries && !adding && (
        <p className="border-t border-line pt-4 text-mute">
          Does it take place again? Add more dates here. Each date has its own places and its own
          sales.
        </p>
      )}
      {isSeries && (
        <Rows>
          {shown.map((one) => (
            <DateRow key={one.id} show={one} now={now} isOpen={one.id === show.id} />
          ))}
        </Rows>
      )}
      {shown.length < all.length || showsAll ? (
        <TextButton
          aria-expanded={showsAll}
          className="mt-2"
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll ? 'Only the next dates' : `All ${plural(all.length, 'date')}`}
        </TextButton>
      ) : null}
      {mayChange && draft && show.status !== EVENT_STATUS.DRAFT && (
        <p className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-[0.625rem] bg-lifted px-4 py-2">
          <span>
            {drafts.length === 1 ? 'One date is' : `${formatCount(drafts.length)} dates are`} not on
            sale yet.
          </span>
          <ConfirmButton
            icon={<People />}
            {...putOnSale(show.name, null, show.explore.state, drafts.length)}
            keep="Not yet"
            onConfirm={() => onPublish(draft.id)}
            says={onSale(show.name, null)}
          >
            {drafts.length === 1 ? 'Put it on sale' : 'Put them on sale'}
          </ConfirmButton>
        </p>
      )}
      {adding && (
        <AddDates
          ref={form}
          show={show}
          doorsAt={doorsAt}
          now={now}
          hourCycle={hourCycle}
          onAdd={onAdd}
          onClose={() => setAdding(false)}
        />
      )}
      {isSeries && mayChange && !show.isPass && !adding && (
        <p className="mt-4 text-[0.9375rem] text-mute">
          Selling a season pass as well? Add it as one more event in this series. It has its own
          number of places.{' '}
          <ActionLink href={`/dashboard/shows/new?passFor=${show.id}`}>
            Add a season pass
          </ActionLink>
        </p>
      )}
    </Panel>
  );
};

const DateRow = ({ show, now, isOpen }: { show: Show; now: string; isOpen: boolean }) => {
  const { id, name, isPass, venue, status, sold, capacity } = show;
  return (
    <li>
      <Link
        href={`/dashboard/shows/${id}`}
        aria-current={isOpen ? 'page' : undefined}
        className={`row-link grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem] ${isOpen ? 'font-bold' : ''}`}
      >
        <span className="min-w-0">
          <span className="figures block font-bold">
            {isPass ? name : eventDays(show, venue.timezone, now)}
          </span>
          <span className="figures text-[0.9375rem] text-mute">
            {status === EVENT_STATUS.DRAFT
              ? `${formatCount(capacity)} places`
              : `${formatCount(sold)} of ${formatCount(capacity)} sold`}
          </span>
        </span>
        <HouseLine show={show} most={40} className="block h-5 max-sm:hidden" />
        <span className="text-right">
          <ShowLabel show={show} now={now} />
        </span>
      </Link>
    </li>
  );
};

const AddDates = ({
  ref,
  show,
  doorsAt,
  now,
  hourCycle,
  onAdd,
  onClose,
}: Pick<Props, 'show' | 'doorsAt' | 'now' | 'hourCycle' | 'onAdd'> & {
  ref: ReturnType<typeof useInPlace>['form'];
  onClose(): void;
}) => {
  const { timezone } = show.venue;
  const { busy, error, run } = useAction();
  const [form, setForm] = useState<DatesForm>(() => {
    const { date, time } = wallClock(show.startsAt, timezone);
    return { ...NO_DATES, time, weekdays: [weekday(date)] };
  });
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const errors = datesErrors(form, timezone, Date.parse(now), 1);
  const add = async () => {
    if (!isEmpty(errors)) {
      setLeft(new Set(Object.keys(errors)));
      setTimeout(() =>
        ref.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-wrong]')?.focus(),
      );
      return;
    }
    const dates = datesOf(form).map((date) =>
      dateLike({ ...show, doorsAt }, momentOf(date, timezone)),
    );
    if (await run(() => onAdd(dates), datesAdded(show.name, dates.length))) {
      onClose();
    }
  };
  return (
    <form
      ref={ref}
      className="mt-4 grid gap-6 border-t border-line pt-5"
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <SeriesFields
        form={form}
        errors={only(errors, (field) => left.has(field))}
        change={(part) => setForm((current) => ({ ...current, ...part(current) }))}
        leaveField={(field) => setLeft((fields) => new Set(fields).add(field))}
        hourCycle={hourCycle}
      />
      <p className="text-mute">
        New dates are like this one: the same venue, prices, words and poster. They are drafts until
        you put them on sale.
      </p>
      {error && (
        <p role="alert" className="border-l-4 border-alert py-1 pl-4 font-medium text-alert">
          {error}
        </p>
      )}
      <SaveOrCancel busy={busy} disabled={false} onCancel={onClose} />
    </form>
  );
};
