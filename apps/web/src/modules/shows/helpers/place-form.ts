import type { Coordinates } from '@kataar/shared';
import type { Errors } from '@/modules/shows/helpers/event-form';
import type { VenueWithMap } from '@/modules/shows/services/shows-api';

export interface GateForm {
  key: number;
  name: string;
  note: string;
  /** As it was pasted. */
  point: string;
}

export interface PlaceForm {
  address: string;
  /** Both numbers in one field, as Google Maps copies them. */
  point: string;
  gates: GateForm[];
  /** The key of the gate of each section. Not in it: any gate. */
  gateOf: Record<string, number>;
}

const POINT = /^\(?\s*(-?\d{1,3}(?:\.\d+)?)(?:\s*,\s*|\s+)(-?\d{1,3}(?:\.\d+)?)\s*\)?$/;
export const POINT_RULE = 'Use the two numbers from Google Maps, such as 12.97883, 77.59962.';

/** "12.97883, 77.59962", or null. */
export const parsePoint = (typed: string): Coordinates | null => {
  const match = POINT.exec(typed.trim());
  if (!match) {
    return null;
  }
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
};

export const pointInWords = (point: Coordinates | null): string =>
  point ? `${point.latitude}, ${point.longitude}` : '';

export const newGate = (gates: GateForm[]): GateForm => ({
  key: Math.max(-1, ...gates.map(({ key }) => key)) + 1,
  name: '',
  note: '',
  point: '',
});

export const gateRemoved = (form: PlaceForm, key: number): PlaceForm => {
  return {
    ...form,
    gates: form.gates.filter((gate) => gate.key !== key),
    gateOf: Object.fromEntries(Object.entries(form.gateOf).filter(([, of]) => of !== key)),
  };
};

export const placeFormOf = ({
  address,
  coordinates,
  gates,
}: Pick<VenueWithMap, 'address' | 'coordinates' | 'gates'>): PlaceForm => {
  return {
    address: address ?? '',
    point: pointInWords(coordinates),
    gates: gates.map(({ name, note, coordinates: point }, key) => ({
      key,
      name,
      note: note ?? '',
      point: pointInWords(point),
    })),
    gateOf: Object.fromEntries(
      gates.flatMap(({ sectionIds }, key) => sectionIds.map((id) => [id, key])),
    ),
  };
};

export const placeErrors = ({ point, gates }: PlaceForm): Errors => {
  const errors: Errors = {};
  const wrong = (typed: string) => typed.trim() !== '' && parsePoint(typed) === null;
  if (wrong(point)) {
    errors.point = POINT_RULE;
  }
  const names = new Set<string>();
  for (const gate of gates) {
    const name = gate.name.trim();
    if (!name) {
      errors[`gate:${gate.key}`] = 'Name this gate, as it is written there.';
    } else if (names.has(name.toLowerCase())) {
      errors[`gate:${gate.key}`] = `Two gates are called ${name}.`;
    }
    names.add(name.toLowerCase());
    if (wrong(gate.point)) {
      errors[`gatePoint:${gate.key}`] = POINT_RULE;
    }
  }
  return errors;
};

/** No venue is wider than this. */
const FAR_KM = 5;
const EARTH_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

const distanceKm = (a: Coordinates, b: Coordinates): number => {
  const [north, east] = [radians(b.latitude - a.latitude), radians(b.longitude - a.longitude)];
  const h =
    Math.sin(north / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(east / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
};

/** Gates so far from their venue that something is wrong, mostly the two numbers in the wrong order: kilometres by key. */
export const farGates = ({ point, gates }: PlaceForm): Record<number, number> => {
  const venue = parsePoint(point);
  if (!venue) {
    return {};
  }
  return Object.fromEntries(
    gates.flatMap(({ key, point: typed }) => {
      const gate = parsePoint(typed);
      const away = gate ? distanceKm(venue, gate) : 0;
      return away > FAR_KM ? [[key, Math.round(away)]] : [];
    }),
  );
};

/** What the API is sent. Only for a form without errors. */
export const toPlaceBody = ({ address, point, gates, gateOf }: PlaceForm) => {
  return {
    address: address.trim() || null,
    coordinates: parsePoint(point),
    gates: gates.map(({ key, name, note, point: typed }) => ({
      name: name.trim(),
      coordinates: parsePoint(typed),
      note: note.trim() || null,
      sectionIds: Object.entries(gateOf).flatMap(([id, of]) => (of === key ? [id] : [])),
    })),
  };
};
