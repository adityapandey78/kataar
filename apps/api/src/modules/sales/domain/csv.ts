/** Excel reads other letters than English ones only when a file starts with this. */
export const CSV_START = '\uFEFF';

/**
 * Someone else's words. A spreadsheet would run what starts like a formula, and in much of Europe it starts a new cell at
 * every semicolon, also at a tab.
 */
export const escapeFormula = (text: string): string => {
  const oneCell = text.replaceAll(/[;\t\r\n]+/g, ' ');
  return /^\s*[=+\-@]/.test(oneCell) ? `'${oneCell}` : oneCell;
};

const cell = (value: string | number): string =>
  /[",\r\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value);

export const csvLine = (values: (string | number)[]): string => `${values.map(cell).join(',')}\r\n`;

/** 249950 paise as "2499.50". */
export const inMajorUnits = (minor: number, currency: string): string => {
  const digits =
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  return (minor / 10 ** digits).toFixed(digits);
};

/** "2027-01-10 19:30", which spreadsheets take for a date. */
export const sheetTime = (moment: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(
    moment,
  );
