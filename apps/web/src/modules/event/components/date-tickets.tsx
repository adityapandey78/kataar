import Link from 'next/link';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { PLACES_LEFT } from '@kataar/shared';
import { TextButton } from '@/common/components/text-button';
import { eventDate, formatFrom, plural } from '@/common/helpers/format';
import type { EventDetails, SeriesDates } from '@/common/types/event';
import { UNBUYABLE_DATE_NOTE } from '@/modules/event/constants/dates';
import {
  askForDate,
  groupByDay,
  noteForDay,
  pickDateOnDay,
  selectVisibleDays,
} from '@/modules/event/helpers/dates';
import type {
  DateRowProps,
  DateTicketProps,
  SeriesDatesProps,
  TimeChipsProps,
} from '@/modules/event/types/components';
import '@/common/components/controls.css';
import '@/modules/event/event.css';

export const DateTickets = ({
  storeSlug,
  event,
  dates: { series, loadingDateId, wasJustChosen, onChoose, onRetry },
}: {
  storeSlug: string;
  event: EventDetails;
  dates: SeriesDatesProps;
}) => {
  const id = useId();
  const { timezone } = event.venue;
  if (series === null) {
    return (
      <p className="mt-6 text-mute">
        It is on other dates too, but they did not load.{' '}
        <TextButton onClick={onRetry}>Try again</TextButton>
      </p>
    );
  }
  const { dates, passes } = series;
  const isOnlyThisDate = dates.length === 1 && passes.length === 0 && dates[0]?.id === event.id;
  if (dates.length === 0 || isOnlyThisDate) {
    return null;
  }

  const days = groupByDay(dates, timezone);
  const chosenId = loadingDateId ?? event.id;
  const chosenDay = days.find(({ times }) => times.some((time) => time.id === chosenId));
  const chosenStart = dates.find((date) => date.id === chosenId)?.startsAt ?? event.startsAt;
  return (
    <div className="mt-7 grid gap-5" aria-busy={loadingDateId !== null}>
      <DateRow
        name={`${id}-day`}
        series={series}
        days={days}
        eventId={event.id}
        chosenDay={chosenDay}
        timezone={timezone}
        isLoading={loadingDateId !== null}
        wasJustChosen={wasJustChosen}
        onChooseDay={(day) => onChoose(pickDateOnDay(day, chosenStart, timezone).id)}
      />
      {chosenDay && chosenDay.times.length > 1 && (
        <TimeChips
          name={`${id}-time`}
          times={chosenDay.times}
          chosenId={chosenId}
          timezone={timezone}
          onChoose={onChoose}
        />
      )}
      {passes.map((pass) => (
        <PassLink key={pass.id} storeSlug={storeSlug} pass={pass} eventId={event.id} />
      ))}
    </div>
  );
};

const DateRow = ({
  name,
  series,
  days,
  eventId,
  chosenDay,
  timezone,
  isLoading,
  wasJustChosen,
  onChooseDay,
}: DateRowProps) => {
  const [showsAll, setShowsAll] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  // Not `scrollIntoView`, which moves the page as well.
  useLayoutEffect(() => {
    const ticket = row.current?.querySelector(':checked')?.parentElement;
    if (row.current && ticket) {
      row.current.scrollLeft =
        ticket.offsetLeft - (row.current.clientWidth - ticket.clientWidth) / 2;
    }
  }, [series]);
  useEffect(() => {
    if (wasJustChosen) {
      row.current?.querySelector<HTMLInputElement>(':checked')?.focus({ preventScroll: true });
    }
  }, [wasJustChosen]);

  const visibleDays = showsAll ? days : selectVisibleDays(days, eventId);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-lg font-bold">{askForDate(days)}</legend>
      <div ref={row} className="date-row" data-all={showsAll || undefined}>
        {visibleDays.map((day) => (
          <DateTicket
            key={day.day}
            name={name}
            day={day}
            timezone={timezone}
            isChosen={day === chosenDay}
            isLoading={isLoading && day === chosenDay}
            onChoose={() => onChooseDay(day)}
          />
        ))}
      </div>
      {(showsAll || visibleDays.length < days.length) && (
        <TextButton
          className="mt-3"
          aria-expanded={showsAll}
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll ? 'Only the next dates' : `All ${plural(days.length, 'date')}`}
        </TextButton>
      )}
    </fieldset>
  );
};

const DateTicket = ({
  name,
  day: { times, note },
  timezone,
  isChosen,
  isLoading,
  onChoose,
}: DateTicketProps) => {
  const { weekday, day, month } = eventDate(times[0]!.startsAt, timezone);
  const isCancelled = note === UNBUYABLE_DATE_NOTE.CANCELLED;
  const isGone =
    isCancelled || note === UNBUYABLE_DATE_NOTE.SOLD_OUT || note === UNBUYABLE_DATE_NOTE.CLOSED;
  return (
    <label
      className="date-ticket"
      data-gone={isGone || undefined}
      data-going={isLoading || undefined}
    >
      {/* It can be looked at with its own link, and not chosen */}
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={isChosen}
        disabled={isCancelled && !isChosen}
        onChange={onChoose}
      />
      <span className="text-sm font-semibold">{weekday}</span>
      <span className={`display text-[2.125rem] ${isCancelled ? 'line-through decoration-2' : ''}`}>
        {day}
      </span>
      <span className="text-sm font-semibold">{month}</span>
      <span className="date-says">{note}</span>
    </label>
  );
};

const TimeChips = ({ name, times, chosenId, timezone, onChoose }: TimeChipsProps) => (
  <fieldset className="min-w-0">
    <legend className="mb-3 font-bold">Choose a time</legend>
    <div className="flex flex-wrap gap-2">
      {times.map((time) => {
        const note = noteForDay([time], timezone);
        return (
          <label key={time.id} className={`chip figures ${time.cancelled ? 'line-through' : ''}`}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={time.id === chosenId}
              disabled={time.cancelled && time.id !== chosenId}
              onChange={() => onChoose(time.id)}
            />
            {eventDate(time.startsAt, timezone).time}
            {note && <span className="font-normal">{note}</span>}
          </label>
        );
      })}
    </div>
  </fieldset>
);

const PassLink = ({
  storeSlug,
  pass,
  eventId,
}: {
  storeSlug: string;
  pass: SeriesDates['passes'][number];
  eventId: string;
}) => (
  <Link
    href={`/${storeSlug}/events/${pass.id}`}
    aria-current={pass.id === eventId ? 'page' : undefined}
    className="pass-row"
  >
    <span className="min-w-0">
      <span className="block font-bold">{pass.name}</span>
      <span className="text-[0.9375rem] text-mute">One ticket for all dates</span>
    </span>
    <span className="figures shrink-0 font-bold">
      {pass.left === PLACES_LEFT.NONE ? 'Sold out' : formatFrom(pass.cheapest)}
    </span>
  </Link>
);
