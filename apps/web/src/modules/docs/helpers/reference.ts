import { JSON_TYPE } from '@/modules/docs/constants/openapi';
import type { ApiDocument, Schema } from '@/modules/docs/types/docs';
import type { ApiCall, FieldInfo } from '@/modules/docs/types/helpers';

export const groupCalls = ({ paths }: ApiDocument): [string, ApiCall[]][] => {
  const calls = Object.entries(paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => ({
      ...operation,
      method: method.toUpperCase(),
      path,
    })),
  );
  return [...Map.groupBy(calls, ({ operationId }) => operationId.split('.')[0]!)];
};

export const getCallAnchor = (operationId: string): string => operationId.replace('.', '-');

export const getFirstSchema = (
  content: Record<string, { schema: Schema }> | undefined,
): Schema | null => Object.values(content ?? {})[0]?.schema ?? null;

export const listFields = (schema: Schema, schemas: Record<string, Schema>): FieldInfo[] => {
  const { properties = {}, required = [] } = findObject(schema, schemas);
  return Object.entries(properties).map(([name, field]) => ({
    name,
    type: describeType(field, schemas),
    required: required.includes(name),
    ...(field.description && { description: field.description }),
    nestedFields: listFields(field, schemas),
  }));
};

const findObject = (schema: Schema, schemas: Record<string, Schema>): Schema => {
  const target = followRef(schema, schemas);
  if (target.items) {
    return findObject(target.items, schemas);
  }
  const [onlyChoice, ...otherChoices] =
    target.anyOf?.filter(({ type }) => type !== JSON_TYPE.NULL) ?? [];
  return onlyChoice && otherChoices.length === 0 ? findObject(onlyChoice, schemas) : target;
};

const followRef = (schema: Schema, schemas: Record<string, Schema>): Schema =>
  schema.$ref ? (schemas[schema.$ref.split('/').at(-1)!] ?? {}) : schema;

export const describeType = (schema: Schema, schemas: Record<string, Schema>): string => {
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
  } = followRef(schema, schemas);
  if (values) {
    return values.join(' | ');
  }
  if (anyOf) {
    return anyOf.map((choice) => describeType(choice, schemas)).join(' or ');
  }
  switch (type) {
    case JSON_TYPE.STRING:
      return STRING_FORMATS[format ?? ''] ?? (maxLength ? `text, up to ${maxLength}` : 'text');
    case JSON_TYPE.INTEGER:
      return `whole number${describeRange(minimum, maximum)}`;
    case JSON_TYPE.NUMBER:
      return `number${describeRange(minimum, maximum)}`;
    case JSON_TYPE.ARRAY:
      return `list of ${items ? describeType(items, schemas) : 'anything'}${maxItems ? `, up to ${maxItems}` : ''}`;
    case JSON_TYPE.BOOLEAN:
      return 'true | false';
    case undefined:
      return 'anything';
    default:
      return type;
  }
};

const describeRange = (minimum: number | undefined, maximum: number | undefined): string => {
  if (minimum === undefined) {
    return '';
  }
  return maximum === undefined ? `, ${minimum} or more` : `, ${minimum} to ${maximum}`;
};

const STRING_FORMATS: Partial<Record<string, string>> = {
  uuid: 'id',
  'date-time': 'time, ISO 8601',
  date: 'date, YYYY-MM-DD',
};
