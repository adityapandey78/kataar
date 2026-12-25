import { daysOf, TICKET_STATUS } from '@kataar/shared';
import { DAY_NAME } from '@/common/constants/day-names';
import { todayIn } from '@/common/helpers/calendar';
import { isOver } from '@/common/helpers/show-state';
import type { MyTicket } from '@/common/services/my-tickets';

export interface MyShow {
  store: MyTicket['store'];
  event: MyTicket['event'];
  tickets: MyTicket[];
}

/** One person's tickets by show: what is still to come, soonest first, what has run for days after today's, and what is done with, latest first. */
export const sortShows = (
  tickets: MyTicket[],
  now: number,
): { coming: MyShow[]; gone: MyShow[] } => {
  const shows = [...Map.groupBy(tickets, ({ event }) => event.id).values()].map((group) => ({
    store: group[0]!.store,
    event: group[0]!.event,
    tickets: group,
  }));
  const startsAt = ({ event }: MyShow) => Date.parse(event.startsAt);
  // An exhibition would be the next thing for six weeks, whatever is on tonight
  const place = (show: MyShow) => {
    const { first, last: today } = daysOf(
      { startsAt: show.event.startsAt, endsAt: new Date(Math.max(now, startsAt(show))) },
      show.event.timezone,
    );
    return today > first ? `${today} later` : first;
  };
  // With every ticket cancelled there is nothing left to go to
  const isGone = (show: MyShow) =>
    isOver(show.event, now) ||
    show.tickets.every(({ status }) => status === TICKET_STATUS.CANCELLED);
  return {
    coming: shows
      .filter((show) => !isGone(show))
      .toSorted((a, b) => place(a).localeCompare(place(b)) || startsAt(a) - startsAt(b)),
    gone: shows.filter(isGone).toSorted((a, b) => startsAt(b) - startsAt(a)),
  };
};

const DAY_MS = 86_400_000;

/** How far away a show is, the way people say it. Counted in dates at the venue, not in hours. */
export const howSoon = (startsAt: string, now: number, timeZone: string): string => {
  const start = Date.parse(startsAt);
  if (now >= start) {
    return 'It is on';
  }
  const days = (Date.parse(todayIn(timeZone, start)) - Date.parse(todayIn(timeZone, now))) / DAY_MS;
  if (days === 0) {
    return DAY_NAME.TODAY;
  }
  if (days === 1) {
    return DAY_NAME.TOMORROW;
  }
  if (days < 14) {
    return `In ${days} days`;
  }
  return `In ${Math.floor(days / 7)} weeks`;
};
