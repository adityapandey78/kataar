// ponytail: the shape of a GSTIN, without its check digit; add that when invoices carry the number.
export const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
/** At least eight digits, however they are grouped. */
// oxlint-disable-next-line no-useless-escape -- the `pattern` of an input is read with the `v` flag, which wants them
export const PHONE_PATTERN = /^\+?(?:[ \(\)\-]*\d){8,}$/;
