export const REFERENCE_LENGTH = 8;

/** For an order, of its hold's id. */
export const referenceOf = (id: string): string => id.slice(-REFERENCE_LENGTH).toUpperCase();
