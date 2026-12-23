export const REFERENCE_LENGTH = 8;

/** The end of an id, as people read it out to each other. For an order, of its hold's id. */
export const referenceOf = (id: string): string => id.slice(-REFERENCE_LENGTH).toUpperCase();
