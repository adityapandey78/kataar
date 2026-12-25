import type { ApiDocument, Operation, Schema } from '@/modules/docs/types';

export interface Call extends Operation {
  method: string;
  path: string;
}

/** One line of a table of fields, with the fields inside it. */
export interface FieldLine {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  inside: FieldLine[];
}

/** The calls under what they are about, in the order the API lists them. */
export const groupCalls = ({ paths }: ApiDocument): [string, Call[]][] => {
  const calls = Object.entries(paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => ({
      ...operation,
      method: method.toUpperCase(),
      path,
    })),
  );
  return [...Map.groupBy(calls, ({ operationId }) => operationId.split('.')[0]!)];
};

/** For the address of a call on the page. */
export const anchorOf = (operationId: string): string => operationId.replace('.', '-');

export const schemaIn = (content: Record<string, { schema: Schema }> | undefined): Schema | null =>
  Object.values(content ?? {})[0]?.schema ?? null;

/** The fields of an object, also of one behind a name, a list or "or null". */
export const fieldLines = (schema: Schema, named: Record<string, Schema>): FieldLine[] => {
  const { properties = {}, required = [] } = objectIn(schema, named);
  return Object.entries(properties).map(([name, field]) => ({
    name,
    type: typeInWords(field, named),
    required: required.includes(name),
    ...(field.description && { description: field.description }),
    inside: fieldLines(field, named),
  }));
};

const objectIn = (schema: Schema, named: Record<string, Schema>): Schema => {
  const whole = resolve(schema, named);
  if (whole.items) {
    return objectIn(whole.items, named);
  }
  const [only, ...others] = whole.anyOf?.filter(({ type }) => type !== 'null') ?? [];
  return only && others.length === 0 ? objectIn(only, named) : whole;
};

const resolve = (schema: Schema, named: Record<string, Schema>): Schema =>
  schema.$ref ? (named[schema.$ref.split('/').at(-1)!] ?? {}) : schema;

export const typeInWords = (schema: Schema, named: Record<string, Schema>): string => {
  const {
    type,
    format,
    enum: values,
    anyOf,
    items,
    minimum,
    maximum,
    maxLength,
    maxItems,
  } = resolve(schema, named);
  if (values) {
    return values.join(' | ');
  }
  if (anyOf) {
    return anyOf.map((one) => typeInWords(one, named)).join(' or ');
  }
  switch (type) {
    case 'string':
      return STRINGS[format ?? ''] ?? (maxLength ? `text, up to ${maxLength}` : 'text');
    case 'integer':
      return `whole number${rangeOf(minimum, maximum)}`;
    case 'number':
      return `number${rangeOf(minimum, maximum)}`;
    case 'array':
      return `list of ${items ? typeInWords(items, named) : 'anything'}${maxItems ? `, up to ${maxItems}` : ''}`;
    case 'boolean':
      return 'true | false';
    case undefined:
      return 'anything';
    default:
      return type;
  }
};

const rangeOf = (minimum: number | undefined, maximum: number | undefined): string => {
  if (minimum === undefined) {
    return '';
  }
  return maximum === undefined ? `, ${minimum} or more` : `, ${minimum} to ${maximum}`;
};

const STRINGS: Partial<Record<string, string>> = {
  uuid: 'id',
  'date-time': 'time, ISO 8601',
  date: 'date, YYYY-MM-DD',
};
