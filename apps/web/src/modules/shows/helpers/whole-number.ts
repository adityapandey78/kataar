/** A whole number from 1 to `max`, or null. */
export const parseWholeNumber = (typed: string, max: number): number | null => {
  const text = typed.replaceAll(/[,\s]/g, '');
  const value = /^\d{1,9}$/.test(text) ? Number(text) : 0;
  return value >= 1 && value <= max ? value : null;
};
