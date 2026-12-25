/** What OpenAPI calls the kinds of a value. */
export const JSON_TYPE = {
  STRING: 'string',
  INTEGER: 'integer',
  NUMBER: 'number',
  ARRAY: 'array',
  BOOLEAN: 'boolean',
  NULL: 'null',
} as const;

/** Where a parameter stands. */
export const PARAMETER_PLACE = { QUERY: 'query', PATH: 'path' } as const;
