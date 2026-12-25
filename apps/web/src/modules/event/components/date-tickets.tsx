import Link from 'next/link';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { PLACES_LEFT } from '@kataar/shared';
import { TextButton } from '@/common/components/text-button';
import { eventDate, formatFrom, plural } from '@/common/helpers/format';
import type { EventDetails, SeriesDates } from '@/common/types/event';
import { DAY_NOTE } from '@/modules/event/constants/dates';
import {
  dateOn,
  daysToChoose,
  daysToShow,
  type DayToChoose,
  wordsToChoose,
} from '@/modules/event/helpers/dates';
import '@/common/components/controls.css';
import '@/modules/event/event.css';

export interface DatesOfEvent {
  /** Null: they did not come. */
  series: SeriesDates | null;
  /** The date that was pressed and is on its way. */
  going: string | null;
  /** This page is one that a press has just brought, so the keyboard has to be put back where it was. */
  isNext: boolean;
  onChoose(id: string): void;
  onRetry(): void;
}

/** The dates of a series as small tickets. One of them is what the rest of the page is about. */
export const DateTickets = ({
  storeSlug,
  event,
  dates: { series, going, isNext, onChoose, onRetry },
}: {
  storeSlug: string;
  event: EventDetails;
  dates: DatesOfEvent;
}) => {
  const [showsAll, setShowsAll] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const id = useId();
  const { timezone } = event.venue;

  // Where the row was pushed to, as far as that matters: the chosen ticket is in sight. Not `scrollIntoView`, which moves the page as well
  useLayoutEffect(() => {
    const ticket = row.current?.querySelector(':checked')?.parentElement;
    if (row.current && ticket) {
      row.current.scrollLeft =
        ticket.offsetLeft - (row.current.clientWidth - ticket.clientWidth) / 2;
    }
  }, [series]);
  useEffect(() => {
    if (isNext) {
      row.current?.querySelector<HTMLInputElement>(':checked')?.focus({ preventScroll: true });
    }
  }, [isNext]);

  if (series === null) {
    return (
      <p className="mt-6 text-mute">
        It is on other dates too, but they did not load.{' '}
        <TextButton onClick={onRetry}>Try again</TextButton>
      </p>
    );
  }
  const days = daysToChoose(series.dates, timezone);
  if (series.dates.length + series.passes.length < 2 && series.dates[0]?.id === event.id) {
    return null;
  }
  if (series.dates.length === 0) {
    return null;
  }

  const chosen = going ?? event.id;
  const today = days.find(({ times }) => times.some((time) => time.id === chosen));
  const like = series.dates.find((date) => date.id === chosen)?.startsAt ?? event.startsAt;
  const shown = showsAll ? days : daysToShow(days, event.id);
  return (
    <div className="mt-7 grid gap-5" aria-busy={going !== null}>
      <fieldset className="min-w-0">
        <legend className="mb-3 text-lg font-bold">{wordsToChoose(days)}</legend>
        <div ref={row} className="date-row" data-all={showsAll || undefined}>
          {shown.map((day) => (
            <DateTicket
              key={day.day}
              name={`${id}-day`}
              day={day}
              timezone={timezone}
              isChosen={day === today}
              isGoing={going !== null && day === today}
              onChoose={() => onChoose(dateOn(day, like, timezone).id)}
            />
          ))}
        </div>
        {(showsAll || shown.length < days.length) && (
          <TextButton
            className="mt-3"
            aria-expanded={showsAll}
            onClick={() => setShowsAll(!showsAll)}
          >
            {showsAll ? 'Only the next dates' : `All ${plural(days.length, 'date')}`}
          </TextButton>
        )}
      </fieldset>
      {today && today.times.length > 1 && (
        <fieldset className="min-w-0">
          <legend className="mb-3 font-bold">Choose a time</legend>
          <div className="flex flex-wrap gap-2">
            {today.times.map((time) => {
              const [{ says }] = daysToChoose([time], timezone) as [DayToChoose];
              return (
                <label
                  key={time.id}
                  className={`chip figures ${time.cancelled ? 'line-through' : ''}`}
                >
                  <input
                    type="radio"
                    name={`${id}-time`}
                    className="sr-only"
                    checked={time.id === chosen}
                    disabled={time.cancelled && time.id !== chosen}
                    onChange={() => onChoose(time.id)}
                  />
                  {eventDate(time.startsAt, timezone).time}
                  {says && <span className="font-normal">{says}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {series.passes.map((pass) => (
        <Link
          key={pass.id}
          href={`/${storeSlug}/events/${pass.id}`}
          aria-current={pass.id === event.id ? 'page' : undefined}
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
      ))}
    </div>
  );
};

interface TicketProps {
  name: string;
  day: DayToChoose;
  timezone: string;
  isChosen: boolean;
  isGoing: boolean;
  onChoose(): void;
}

const DateTicket = ({
  name,
  day: { times, says },
  timezone,
  isChosen,
  isGoing,
  onChoose,
}: TicketProps) => {
  const { weekday, day, month } = eventDate(times[0]!.startsAt, timezone);
  const isOff = says === DAY_NOTE.CANCELLED;
  return (
    <label
      className="date-ticket"
      data-gone={says === DAY_NOTE.SOLD_OUT || says === DAY_NOTE.CLOSED || isOff || undefined}
      data-going={isGoing || undefined}
    >
      {/* It can be looked at with its own link, and not chosen */}
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={isChosen}
        disabled={isOff && !isChosen}
        onChange={onChoose}
      />
      <span className="text-sm font-semibold">{weekday}</span>
      <span className={`display text-[2.125rem] ${isOff ? 'line-through decoration-2' : ''}`}>
        {day}
      </span>
      <span className="text-sm font-semibold">{month}</span>
      <span className="date-says">{says}</span>
    </label>
  );
};
