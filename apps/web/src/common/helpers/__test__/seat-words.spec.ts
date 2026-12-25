import { describe, expect, it } from 'vitest';
import { linesInWords, seatName } from '@/common/helpers/seat-words';

describe('seatName', () => {
  it('joins row and number, with a dash where both are numbers', () => {
    expect(seatName({ row: 'C', number: 12 })).toBe('C12');
    expect(seatName({ row: '3', number: 16 })).toBe('3-16');
  });
});

const seat = (row: string, number: number) => ({ section: 'Lower Stand', seat: { row, number } });

describe('linesInWords', () => {
  it('says each section once, with its seats, or how many where nobody has a fixed seat', () => {
    const floor = { section: 'Floor', seat: null };
    expect(linesInWords([seat('C', 12), seat('C', 13), floor, floor])).toBe(
      'Lower Stand C12, C13 and Floor x 2',
    );
  });
});
