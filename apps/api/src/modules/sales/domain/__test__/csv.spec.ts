import { describe, expect, it } from 'vitest';
import { csvLine, escapeFormula, inMajorUnits, sheetTime } from '@/modules/sales/domain/csv.js';

describe('the orders file', () => {
  it('quotes only what would break a line', () => {
    expect(csvLine(['Asha', 'Rao, "A"', 'two\nlines', 3])).toBe(
      'Asha,"Rao, ""A""","two\nlines",3\r\n',
    );
  });

  it.each(['=1+1', '+91 98', '-2', '@SUM(A1)', ' =1+1'])(
    'does not let %j run in a spreadsheet',
    (text) => {
      expect(escapeFormula(text)).toBe(`'${text}`);
    },
  );

  it('starts no second cell where semicolons or tabs separate them', () => {
    expect(['A;=1+1', '\t=1+1', 'A\r\n=1'].map(escapeFormula)).toEqual([
      'A =1+1',
      "' =1+1",
      'A =1',
    ]);
  });

  it('leaves names alone', () => {
    expect(escapeFormula('Anne-Marie = me@home')).toBe('Anne-Marie = me@home');
  });

  it('writes money and times the way a sheet reads them', () => {
    expect([inMajorUnits(249_950, 'INR'), inMajorUnits(-500, 'JPY')]).toEqual(['2499.50', '-500']);
    expect(sheetTime(new Date('2027-01-10T14:00:00Z'), 'Asia/Kolkata')).toBe('2027-01-10 19:30');
  });
});
