import type { EventDetails, SeatMap, SeatMapRow, TicketLine } from './types';

/** What a buyer has picked: seats by index, and places per standing section. */
export interface Selection {
  seats: ReadonlySet<number>;
  quantities: Record<string, number>;
}

export const EMPTY_SELECTION: Selection = { seats: new Set(), quantities: {} };

export const ticketCount = ({ seats, quantities }: Selection) => seats.size + Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);

export function toggleSeat(selection: Selection, index: number, maxTickets: number): Selection {
  const seats = new Set(selection.seats);
  if (!seats.delete(index)) {
    if (ticketCount(selection) >= maxTickets) return selection;
    seats.add(index);
  }
  return { ...selection, seats };
}

/** Sets a standing section's quantity, no higher than the event's limit leaves room for. */
export function setQuantity(selection: Selection, sectionId: string, quantity: number, maxTickets: number): Selection {
  const others = ticketCount(selection) - (selection.quantities[sectionId] ?? 0);
  const allowed = Math.max(0, Math.min(quantity, maxTickets - others));
  return { ...selection, quantities: { ...selection.quantities, [sectionId]: allowed } };
}

/** The selection without seats that are no longer free, or null when all still are. */
export function withoutTakenSeats(selection: Selection, isFree: (index: number) => boolean): Selection | null {
  const seats = new Set([...selection.seats].filter(isFree));
  return seats.size === selection.seats.size ? null : { ...selection, seats };
}

export function findSeat(seatMap: SeatMap, index: number): { sectionId: string; row: string; number: number } | null {
  for (const section of seatMap.sections) {
    const row = section.rows.find((candidate) => contains(candidate, index));
    if (row) return { sectionId: section.id, row: row.label, number: index - row.firstIndex + 1 };
  }
  return null;
}

const contains = (row: SeatMapRow, index: number) => index >= row.firstIndex && index < row.firstIndex + row.seats;

/** The selection as the buyer reads it, with its price. */
export function summarize(selection: Selection, event: EventDetails, seatMap: SeatMap | null): { lines: TicketLine[]; count: number; totalMinor: number; currency: string } {
  const lines: TicketLine[] = [];
  let totalMinor = 0;
  const sectionOf = (id: string) => event.sections.find((section) => section.id === id);

  for (const index of [...selection.seats].toSorted((a, b) => a - b)) {
    const seat = seatMap && findSeat(seatMap, index);
    const section = seat && sectionOf(seat.sectionId);
    if (!seat || !section) continue;
    lines.push({ section: section.name, seat: { row: seat.row, number: seat.number } });
    totalMinor += section.priceMinor;
  }
  for (const [sectionId, quantity] of Object.entries(selection.quantities)) {
    const section = sectionOf(sectionId);
    if (section) lines.push(...standingLines(section.name, quantity));
    totalMinor += (section?.priceMinor ?? 0) * quantity;
  }
  return { lines, count: lines.length, totalMinor, currency: event.sections[0]?.currency ?? 'INR' };
}

export const standingLines = (section: string, quantity: number): TicketLine[] => Array.from({ length: quantity }, () => ({ section, seat: null }));
