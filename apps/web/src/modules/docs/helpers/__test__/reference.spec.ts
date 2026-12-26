import { describe, expect, it } from 'vitest';
import { listFields, groupCalls, describeType } from '@/modules/docs/helpers/reference';
import type { ApiDocument, Operation, Schema } from '@/modules/docs/types/docs';

const schemas: Record<string, Schema> = {
  Seat: { type: 'object', properties: { row: { type: 'string' } }, required: ['row'] },
};
const seat = { $ref: '#/components/schemas/Seat' };

const call = (operationId: string): Operation => ({ operationId, summary: '', responses: {} });

describe('the API reference in words', () => {
  it.each<[Schema, string]>([
    [{ type: 'string', format: 'uuid' }, 'id'],
    [{ type: 'string', maxLength: 80 }, 'text, up to 80'],
    [{ type: 'string', enum: ['a', 'b'] }, 'a | b'],
    [{ type: 'integer', minimum: 1, maximum: 100 }, 'whole number, 1 to 100'],
    [{ type: 'integer', minimum: 1 }, 'whole number, 1 or more'],
    [{ type: 'number', minimum: -360, maximum: 360 }, 'number, -360 to 360'],
    [
      { anyOf: [{ type: 'string', format: 'date-time' }, { type: 'null' }] },
      'time, ISO 8601 or null',
    ],
    [{ type: 'array', items: seat, maxItems: 5 }, 'list of object, up to 5'],
    [{}, 'anything'],
  ])('%j', (schema, words) => expect(describeType(schema, schemas)).toBe(words));

  it('opens up what is inside a list, a name and "or null"', () => {
    const nestedFields = [{ name: 'row', type: 'text', required: true, nestedFields: [] }];
    const schema: Schema = {
      type: 'object',
      required: ['seats'],
      properties: {
        seats: { type: 'array', items: seat },
        best: { anyOf: [seat, { type: 'null' }], description: 'Ours.' },
      },
    };
    expect(listFields(schema, schemas)).toEqual([
      { name: 'seats', type: 'list of object', required: true, nestedFields },
      { name: 'best', type: 'object or null', required: false, description: 'Ours.', nestedFields },
    ]);
  });

  it('puts the calls under what they are about', () => {
    const document = {
      paths: {
        '/a': { get: call('events.list'), post: call('events.create') },
        '/b': { get: call('orders.list') },
      },
    } as unknown as ApiDocument;
    expect(
      groupCalls(document).map(([group, calls]) => [
        group,
        calls.map(({ method, path }) => `${method} ${path}`),
      ]),
    ).toEqual([
      ['events', ['GET /a', 'POST /a']],
      ['orders', ['GET /b']],
    ]);
  });
});
