import type { TicketLine } from '@/common/types/event';

/** "C12", but "3-16" when the row is a number too. */
export const seatName = ({ row, number }: NonNullable<TicketLine['seat']>) =>
  /\d$/.test(row) ? `${row}-${number}` : `${row}${number}`;

/** "Lower Stand C12, C13 and Floor x 2" */
export const linesInWords = (lines: TicketLine[]): string => {
  const bySection = Map.groupBy(lines, (line) => line.section);
  return [...bySection]
    .map(([section, group]) => {
      const seats = group.flatMap(({ seat }) => (seat ? [seatName(seat)] : []));
      return seats.length > 0 ? `${section} ${seats.join(', ')}` : `${section} x ${group.length}`;
    })
    .join(' and ');
};
