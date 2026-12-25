import type { Told } from '@/common/components/notice';
import { MOOD } from '@/common/constants/moods';
import { formatCount, plural } from '@/common/helpers/format';
import { seatName } from '@/common/helpers/seat-words';
import { standingLines } from '@/common/helpers/standing-lines';
import type { EventDetails, SeatMap, SeatMapRow, TicketLine } from '@/common/types/event';

/** What a buyer has picked: seats by index, and places per standing section. */
export interface Selection {
  seats: ReadonlySet<number>;
  quantities: Record<string, number>;
}

export const EMPTY_SELECTION: Selection = { seats: new Set(), quantities: {} };

export const ticketCount = ({ seats, quantities }: Selection) =>
  seats.size + Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);

export const toggleSeat = (selection: Selection, index: number, maxTickets: number): Selection => {
  const seats = new Set(selection.seats);
  if (!seats.delete(index)) {
    if (ticketCount(selection) >= maxTickets) {
      return selection;
    }
    seats.add(index);
  }
  return { ...selection, seats };
};

/** Sets a standing section's quantity, no higher than the event's limit leaves room for. */
export const setQuantity = (
  selection: Selection,
  sectionId: string,
  quantity: number,
  maxTickets: number,
): Selection => {
  const others = ticketCount(selection) - (selection.quantities[sectionId] ?? 0);
  const allowed = Math.max(0, Math.min(quantity, maxTickets - others));
  return { ...selection, quantities: { ...selection.quantities, [sectionId]: allowed } };
};

/** The selection without seats that are no longer free, or null when all still are. */
export const withoutTakenSeats = (
  selection: Selection,
  isFree: (index: number) => boolean,
): Selection | null => {
  const seats = new Set([...selection.seats].filter(isFree));
  return seats.size === selection.seats.size ? null : { ...selection, seats };
};

type Sections = Pick<EventDetails, 'sections'>;

/** What goes along to another date: everything where that date has the same sections, and nothing in another venue, whose seats only have the same numbers. */
export const carriedTo = (selection: Selection, from: Sections, to: Sections): Selection =>
  from.sections.length === to.sections.length &&
  from.sections.every(({ id }) => to.sections.some((section) => section.id === id))
    ? selection
    : EMPTY_SELECTION;

export const elsewhereInWords = (day: string): Told => ({
  title: `${day} is at another venue`,
  text: 'The places you picked are not there, so nothing is picked now. Choose others, or another date.',
  mark: MOOD.PITY,
});

/** What was picked for another date of the series, or before signing in, as far as it is free here and now. Null when all of it is. */
export const fittedTo = (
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
  const fitted = { seats, quantities };
  return ticketCount(fitted) === ticketCount(selection) ? null : fitted;
};

export const fewerInWords = (before: number, after: number, day: string): Told => ({
  title: `${day} has fewer places left`,
  text: `${after === 0 ? 'What you picked is not free on this date, so nothing is picked now.' : `${after} of your ${before} places ${after === 1 ? 'is' : 'are'} still picked.`} Choose others, or another date.`,
  mark: MOOD.PITY,
});

/** What the buyer has lost to others. Seats are named, so that a second loss does not look like the first. */
export const takenInWords = (
  before: Selection,
  after: Selection,
  seatMap: SeatMap | null,
): Told => {
  const [had, has] = [ticketCount(before), ticketCount(after)];
  const lost = [...before.seats]
    .filter((index) => !after.seats.has(index))
    .toSorted((a, b) => a - b);
  const names = lost.flatMap((index) => (seatMap && findSeat(seatMap, index)) ?? []).map(seatName);

  const title = (): string => {
    if (had - has > lost.length) {
      return `${formatCount(had - has)} of your ${formatCount(had)} places ${had - has === 1 ? 'is' : 'are'} taken`;
    }
    if (names.length === 1) {
      return `Seat ${names[0]} has been taken`;
    }
    if (names.length === 2) {
      return `Seats ${names.join(' and ')} are taken`;
    }
    return `${formatCount(lost.length)} of your seats are taken`;
  };
  return {
    title: title(),
    text: `${stillPicked(has)} ${had - has === 1 ? 'Choose another one.' : 'Choose others.'} Seats are kept for you only once you press Hold tickets.`,
    mark: MOOD.PITY,
  };
};

const stillPicked = (count: number): string => {
  if (count === 0) {
    return 'Nothing is picked now.';
  }
  return count === 1
    ? 'Your other place is still picked.'
    : `Your other ${count} places are still picked.`;
};

/** Sales have closed, or their turn is over, while places were picked and not yet held. */
export const letGoInWords = (count: number): Told => ({
  text:
    count === 1
      ? 'The place you picked was not held, so others can take it.'
      : `The ${count} places you picked were not held, so others can take them.`,
  mark: MOOD.PITY,
});

/** `standing`: some of them are not seats, which are easily forgotten here. */
export const limitInWords = (limit: number, standing: boolean): string =>
  `That is the limit of ${plural(limit, 'ticket')}. Remove ${limit === 1 ? 'it' : 'one'} to change seats.${standing ? ' Standing places count too.' : ''}`;

/** What one order can have, and what all orders of one person can have together. */
export const mostInWords = ({
  maxTicketsPerHold: each,
  maxTicketsPerPerson: all,
}: Pick<EventDetails, 'maxTicketsPerHold' | 'maxTicketsPerPerson'>): string => {
  const upTo = `Up to ${plural(each, 'ticket')}`;
  if (all === null) {
    return `${upTo} each time.`;
  }
  return all === each
    ? `${upTo} per person.`
    : `${upTo} each time, and no more than ${all} per person.`;
};

export const findSeat = (
  seatMap: SeatMap,
  index: number,
): { sectionId: string; row: string; number: number } | null => {
  for (const section of seatMap.sections) {
    const row = section.rows.find((candidate) => contains(candidate, index));
    if (row) {
      return { sectionId: section.id, row: row.label, number: index - row.firstIndex + 1 };
    }
  }
  return null;
};

const contains = (row: SeatMapRow, index: number) =>
  index >= row.firstIndex && index < row.firstIndex + row.seats;

/** The selection as the buyer reads it, with its price. */
export const summarize = (
  selection: Selection,
  event: EventDetails,
  seatMap: SeatMap | null,
): { lines: TicketLine[]; count: number; totalMinor: number; currency: string } => {
  const lines: TicketLine[] = [];
  let totalMinor = 0;
  const sectionOf = (id: string) => event.sections.find((section) => section.id === id);

  for (const index of [...selection.seats].toSorted((a, b) => a - b)) {
    const seat = seatMap && findSeat(seatMap, index);
    const section = seat && sectionOf(seat.sectionId);
    if (!seat || !section) {
      continue;
    }
    lines.push({ section: section.name, seat: { row: seat.row, number: seat.number } });
    totalMinor += section.priceMinor;
  }
  for (const [sectionId, quantity] of Object.entries(selection.quantities)) {
    const section = sectionOf(sectionId);
    if (section) {
      lines.push(...standingLines(section.name, quantity));
    }
    totalMinor += (section?.priceMinor ?? 0) * quantity;
  }
  return { lines, count: lines.length, totalMinor, currency: event.sections[0]?.currency ?? 'INR' };
};
