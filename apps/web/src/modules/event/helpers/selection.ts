import { CURRENCY } from '@/common/constants/currency';
import { MOOD } from '@/common/constants/moods';
import { formatCount, plural } from '@/common/helpers/format';
import { seatName } from '@/common/helpers/seat-text';
import { standingLines } from '@/common/helpers/standing-lines';
import type { NoticeContent } from '@/common/types/components';
import type { EventDetails, SeatMap, SeatMapRow, TicketLine } from '@/common/types/event';
import type { Selection, WithSections } from '@/modules/event/types/helpers';
import type { HoldRequest } from '@/modules/event/types/services';

export const EMPTY_SELECTION: Selection = { seats: new Set(), quantities: {} };

export const countTickets = ({ seats, quantities }: Selection) =>
  seats.size + Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);

export const toggleSeat = (selection: Selection, index: number, maxTickets: number): Selection => {
  const seats = new Set(selection.seats);
  if (!seats.delete(index)) {
    if (countTickets(selection) >= maxTickets) {
      return selection;
    }
    seats.add(index);
  }
  return { ...selection, seats };
};

export const setQuantity = (
  selection: Selection,
  sectionId: string,
  quantity: number,
  maxTickets: number,
): Selection => {
  const others = countTickets(selection) - (selection.quantities[sectionId] ?? 0);
  const allowed = Math.max(0, Math.min(quantity, maxTickets - others));
  return { ...selection, quantities: { ...selection.quantities, [sectionId]: allowed } };
};

export const toStandingRequest = ({ quantities }: Selection): HoldRequest['generalAdmission'] =>
  Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([sectionId, quantity]) => ({ sectionId, quantity }));

/** The selection without seats that are no longer free, or null when all still are. */
export const removeTakenSeats = (
  selection: Selection,
  isFree: (index: number) => boolean,
): Selection | null => {
  const seats = new Set([...selection.seats].filter(isFree));
  return seats.size === selection.seats.size ? null : { ...selection, seats };
};

/** What goes along to another date: everything where that date has the same sections, and nothing in another venue, whose seats only have the same numbers. */
export const carryToOtherDate = (
  selection: Selection,
  from: WithSections,
  to: WithSections,
): Selection =>
  from.sections.length === to.sections.length &&
  from.sections.every(({ id }) => to.sections.some((section) => section.id === id))
    ? selection
    : EMPTY_SELECTION;

export const otherVenueNotice = (day: string): NoticeContent => ({
  title: `${day} is at another venue`,
  text: 'The places you picked are not there, so nothing is picked now. Choose others, or another date.',
  icon: MOOD.PITY,
});

/** What was picked for another date of the series, or before signing in, as far as it is free here and now. Null when all of it is. */
export const limitToAvailable = (
  selection: Selection,
  { isFree, left }: { isFree(index: number): boolean; left: Record<string, number> },
): Selection | null => {
  const seats = new Set([...selection.seats].filter(isFree));
  const quantities = Object.fromEntries(
    Object.entries(selection.quantities).map(([id, quantity]) => [
      id,
      Math.min(quantity, left[id] ?? 0),
    ]),
  );
  const available = { seats, quantities };
  return countTickets(available) === countTickets(selection) ? null : available;
};

export const fewerPlacesNotice = (before: number, after: number, day: string): NoticeContent => ({
  title: `${day} has fewer places left`,
  text: `${after === 0 ? 'What you picked is not free on this date, so nothing is picked now.' : `${after} of your ${before} places ${after === 1 ? 'is' : 'are'} still picked.`} Choose others, or another date.`,
  icon: MOOD.PITY,
});

/** Seats are named, so that a second loss does not look like the first. */
export const takenPlacesNotice = (
  before: Selection,
  after: Selection,
  seatMap: SeatMap | null,
): NoticeContent => {
  const countBefore = countTickets(before);
  const countAfter = countTickets(after);
  const lostCount = countBefore - countAfter;
  const lostSeats = [...before.seats]
    .filter((index) => !after.seats.has(index))
    .toSorted((a, b) => a - b);
  const seatNames = lostSeats
    .flatMap((index) => (seatMap && findSeat(seatMap, index)) ?? [])
    .map(seatName);

  const title = (): string => {
    if (lostCount > lostSeats.length) {
      return `${formatCount(lostCount)} of your ${formatCount(countBefore)} places ${lostCount === 1 ? 'is' : 'are'} taken`;
    }
    if (seatNames.length === 1) {
      return `Seat ${seatNames[0]} has been taken`;
    }
    if (seatNames.length === 2) {
      return `Seats ${seatNames.join(' and ')} are taken`;
    }
    return `${formatCount(lostSeats.length)} of your seats are taken`;
  };
  return {
    title: title(),
    text: `${describeRemaining(countAfter)} ${lostCount === 1 ? 'Choose another one.' : 'Choose others.'} Seats are kept for you only once you press Hold tickets.`,
    icon: MOOD.PITY,
  };
};

const describeRemaining = (count: number): string => {
  if (count === 0) {
    return 'Nothing is picked now.';
  }
  return count === 1
    ? 'Your other place is still picked.'
    : `Your other ${count} places are still picked.`;
};

export const selectionLostNotice = (count: number): NoticeContent => ({
  text:
    count === 1
      ? 'The place you picked was not held, so others can take it.'
      : `The ${count} places you picked were not held, so others can take them.`,
  icon: MOOD.PITY,
});

/** `hasStanding`: some of them are not seats, which are easily forgotten here. */
export const formatReachedLimit = (limit: number, hasStanding: boolean): string =>
  `That is the limit of ${plural(limit, 'ticket')}. Remove ${limit === 1 ? 'it' : 'one'} to change seats.${hasStanding ? ' Standing places count too.' : ''}`;

export const formatTicketLimits = ({
  maxTicketsPerHold,
  maxTicketsPerPerson,
}: Pick<EventDetails, 'maxTicketsPerHold' | 'maxTicketsPerPerson'>): string => {
  const upTo = `Up to ${plural(maxTicketsPerHold, 'ticket')}`;
  if (maxTicketsPerPerson === null) {
    return `${upTo} each time.`;
  }
  return maxTicketsPerPerson === maxTicketsPerHold
    ? `${upTo} per person.`
    : `${upTo} each time, and no more than ${maxTicketsPerPerson} per person.`;
};

export const findSeat = (
  seatMap: SeatMap,
  index: number,
): { sectionId: string; row: string; number: number } | null => {
  for (const section of seatMap.sections) {
    const row = section.rows.find((candidate) => rowContains(candidate, index));
    if (row) {
      return { sectionId: section.id, row: row.label, number: index - row.firstIndex + 1 };
    }
  }
  return null;
};

const rowContains = (row: SeatMapRow, index: number) =>
  index >= row.firstIndex && index < row.firstIndex + row.seats;

export const summarize = (
  selection: Selection,
  event: EventDetails,
  seatMap: SeatMap | null,
): { lines: TicketLine[]; count: number; totalMinor: number; currency: string } => {
  const lines: TicketLine[] = [];
  let totalMinor = 0;
  const findSection = (id: string) => event.sections.find((section) => section.id === id);

  for (const index of [...selection.seats].toSorted((a, b) => a - b)) {
    const seat = seatMap && findSeat(seatMap, index);
    const section = seat && findSection(seat.sectionId);
    if (!seat || !section) {
      continue;
    }
    lines.push({ section: section.name, seat: { row: seat.row, number: seat.number } });
    totalMinor += section.priceMinor;
  }
  for (const [sectionId, quantity] of Object.entries(selection.quantities)) {
    const section = findSection(sectionId);
    if (section) {
      lines.push(...standingLines(section.name, quantity));
    }
    totalMinor += (section?.priceMinor ?? 0) * quantity;
  }
  return {
    lines,
    count: lines.length,
    totalMinor,
    currency: event.sections[0]?.currency ?? CURRENCY,
  };
};
