import { describe, expect, it } from 'vitest';
import {
  findDistantGates,
  removeGate,
  createGate,
  parsePoint,
  validatePlace,
  toPlaceForm,
  toPlaceBody,
} from '@/modules/shows/helpers/place-form';
import type { PlaceForm } from '@/modules/shows/types/helpers';

const STADIUM = '12.97883, 77.59962';
const venue = {
  address: 'MG Road',
  coordinates: { latitude: 12.97883, longitude: 77.59962 },
  sections: [{ id: 'a' }, { id: 'b' }],
  gates: [
    {
      id: 'g4',
      name: 'Gate 4',
      coordinates: { latitude: 12.9795, longitude: 77.6001 },
      note: 'Metro side',
      sectionIds: ['a'],
    },
    { id: 'g1', name: 'Gate 1', coordinates: null, note: null, sectionIds: [] },
  ],
};
const form = toPlaceForm(venue);
const gate = (change: Partial<PlaceForm['gates'][number]>): PlaceForm => ({
  ...form,
  gates: [{ ...form.gates[0]!, ...change }],
});

describe('a point', () => {
  it.each([
    [STADIUM, 12.97883, 77.59962],
    ['12.97883 77.59962', 12.97883, 77.59962],
    ['(12.97883, 77.59962)', 12.97883, 77.59962],
    ['-33.8568,151.2153', -33.8568, 151.2153],
  ])('is read from %s', (typed, latitude, longitude) => {
    expect(parsePoint(typed)).toEqual({ latitude, longitude });
  });

  it.each(['12.97883', '91, 10', '10, 181', 'MG Road', '12,97 77,59', '1, 2, 3', ''])(
    'is not read from "%s"',
    (typed) => {
      expect(parsePoint(typed)).toBeNull();
    },
  );
});

describe('the way there', () => {
  it('goes to the API and back without a change', () => {
    expect(toPlaceBody(form)).toEqual({
      address: venue.address,
      coordinates: venue.coordinates,
      gates: venue.gates.map(({ id: _id, ...rest }) => rest),
    });
  });

  it('may be empty', () => {
    const empty: PlaceForm = { address: ' ', point: '', gates: [], gateBySection: {} };
    expect(validatePlace(empty)).toEqual({});
    expect(toPlaceBody(empty)).toEqual({ address: null, coordinates: null, gates: [] });
  });

  it('says what is wrong, by field', () => {
    expect(validatePlace({ ...form, point: 'somewhere' })).toHaveProperty('point');
    expect(validatePlace(gate({ name: ' ' }))).toHaveProperty('gate:0');
    expect(validatePlace(gate({ point: '200, 10' }))).toHaveProperty('gatePoint:0');
    expect(
      validatePlace({ ...form, gates: [form.gates[0]!, { ...form.gates[1]!, name: 'gate 4 ' }] }),
    ).toEqual({ 'gate:1': 'Two gates are called gate 4.' });
  });

  it('asks about a gate more than 5 km away, as when two numbers change places', () => {
    expect(findDistantGates(form)).toEqual({});
    expect(findDistantGates(gate({ point: '12.97883, 77.65' }))).toEqual({ 0: 5 });
    expect(findDistantGates(gate({ point: '77.6001, 12.9795' }))[0]).toBeGreaterThan(5_000);
    expect(findDistantGates({ ...gate({ point: '77.6001, 12.9795' }), point: '' })).toEqual({});
  });

  it('gives the sections of a removed gate back to every gate', () => {
    const without = removeGate(form, 0);
    expect(without.gates.map(({ name }) => name)).toEqual(['Gate 1']);
    expect(toPlaceBody(without).gates).toEqual([
      { name: 'Gate 1', coordinates: null, note: null, sectionIds: [] },
    ]);
    // Nor may a gate that is added later inherit them, though it takes the key of the last one
    const alone = gate({});
    const none = removeGate(alone, 0);
    expect(
      toPlaceBody({ ...none, gates: [{ ...createGate(none.gates), name: 'Gate 9' }] }).gates,
    ).toEqual([{ name: 'Gate 9', coordinates: null, note: null, sectionIds: [] }]);
  });
});
