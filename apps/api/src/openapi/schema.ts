import type { StreamableFile } from '@nestjs/common';

/**
 * A JSON schema that knows the TypeScript type it stands for. The types are compared exactly, so an answer or a request
 * that changes without its description fails the typecheck.
 */
export interface Schema<T> {
  json: Record<string, unknown>;
  /** Only for the compiler. A function of T both ways, so neither a wider nor a narrower type fits. */
  readonly type?: (value: T) => T;
}
interface Optional<T> extends Schema<T> {
  isOptional: true;
}
/** A field that may be left out in TypeScript must be described as such. One with a default may be. */
type FieldOf<V> = undefined extends V ? Optional<Exclude<V, undefined>> : Schema<V> | Optional<V>;
type FieldsOf<T> = { [K in keyof T]-?: FieldOf<T[K]> };

export const text: Schema<string> = { json: { type: 'string' } };
export const id: Schema<string> = { json: { type: 'string', format: 'uuid' } };
export const time: Schema<Date> = { json: { type: 'string', format: 'date-time' } };
/** The same in a request, where it is still a string. */
export const moment: Schema<string> = { json: { type: 'string', format: 'date-time' } };
export const day: Schema<string> = { json: { type: 'string', format: 'date' } };
export const whole: Schema<number> = { json: { type: 'integer' } };
export const decimal: Schema<number> = { json: { type: 'number' } };
export const yesNo: Schema<boolean> = { json: { type: 'boolean' } };
export const anything: Schema<unknown> = { json: {} };
export const nothing: Schema<void> = { json: {} };
export const csv: Schema<StreamableFile> = { json: { type: 'string' } };

export const about = <T>(schema: Schema<T>, description: string): Schema<T> => {
  return { json: { ...schema.json, description } };
};
export const money = about(whole, "In the currency's smallest unit, such as paise.");

export const long = (minLength: number, maxLength: number): Schema<string> => ({
  json: { type: 'string', minLength, maxLength },
});
export const short = (max: number): Schema<string> => long(1, max);
export const atLeast = (minimum: number): Schema<number> => ({
  json: { type: 'integer', minimum },
});
export const decimalBetween = (minimum: number, maximum: number): Schema<number> => ({
  json: { type: 'number', minimum, maximum },
});
export const between = (minimum: number, maximum: number): Schema<number> => ({
  json: { type: 'integer', minimum, maximum },
});
export const oneOf = <const T extends string>(values: readonly T[]): Schema<T> => ({
  json: { type: 'string', enum: values },
});
export const list = <T>(
  items: Schema<T>,
  limits: { minItems?: number; maxItems?: number } = {},
): Schema<T[]> => ({ json: { type: 'array', items: items.json, ...limits } });
export const orNull = <T>(schema: Schema<T>): Schema<T | null> => ({
  json: { anyOf: [schema.json, { type: 'null' }] },
});
export const byKey = <T>(values: Schema<T>): Schema<Record<string, T>> => ({
  json: { type: 'object', additionalProperties: values.json },
});
export const optional = <T>(schema: Schema<T>): Optional<T> => ({
  json: schema.json,
  isOptional: true,
});

export const object = <T>(fields: FieldsOf<T>): Schema<T> => {
  const entries = Object.entries(fields as Record<string, { json: Record<string, unknown> }>);
  return {
    json: {
      type: 'object',
      properties: Object.fromEntries(entries.map(([field, { json }]) => [field, json])),
      required: entries
        .filter(([, described]) => !('isOptional' in described))
        .map(([field]) => field),
    },
  };
};

const named = new Map<string, Record<string, unknown>>();

/** Gives a schema a name, which is also the name of its type in the SDK. */
export const name = <T>(title: string, schema: Schema<T>): Schema<T> => {
  if (named.has(title)) {
    throw new Error(`Two schemas are called ${title}`);
  }
  named.set(title, schema.json);
  return { json: { $ref: `#/components/schemas/${title}` } };
};

export const namedSchemas = (): Record<string, unknown> =>
  Object.fromEntries([...named].toSorted(([a], [b]) => a.localeCompare(b)));
