import type { Coordinates } from '@kataar/shared';
import { toRadians } from '@/modules/shows/helpers/angle';
import type { Errors, GateForm, PlaceForm } from '@/modules/shows/types/helpers';
import type { VenueWithMap } from '@/modules/shows/types/services';

const TYPED_POINT = /^\(?\s*(-?\d{1,3}(?:\.\d+)?)(?:\s*,\s*|\s+)(-?\d{1,3}(?:\.\d+)?)\s*\)?$/;
const POINT_RULE = 'Use the two numbers from Google Maps, such as 12.97883, 77.59962.';

/** "12.97883, 77.59962", or null. */
export const parsePoint = (typed: string): Coordinates | null => {
  const match = TYPED_POINT.exec(typed.trim());
  if (!match) {
    return null;
  }
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
};

export const formatPoint = (point: Coordinates | null): string =>
  point ? `${point.latitude}, ${point.longitude}` : '';

export const createGate = (gates: GateForm[]): GateForm => ({
  key: Math.max(-1, ...gates.map(({ key }) => key)) + 1,
  name: '',
  note: '',
  point: '',
});

export const removeGate = (form: PlaceForm, key: number): PlaceForm => {
  return {
    ...form,
    gates: form.gates.filter((gate) => gate.key !== key),
    gateBySection: Object.fromEntries(
      Object.entries(form.gateBySection).filter(([, gateKey]) => gateKey !== key),
    ),
  };
};

export const toPlaceForm = ({
  address,
  coordinates,
  gates,
}: Pick<VenueWithMap, 'address' | 'coordinates' | 'gates'>): PlaceForm => {
  return {
    address: address ?? '',
    point: formatPoint(coordinates),
    gates: gates.map(({ name, note, coordinates: point }, key) => ({
      key,
      name,
      note: note ?? '',
      point: formatPoint(point),
    })),
    gateBySection: Object.fromEntries(
      gates.flatMap(({ sectionIds }, key) => sectionIds.map((id) => [id, key])),
    ),
  };
};

export const validatePlace = ({ point, gates }: PlaceForm): Errors => {
  const errors: Errors = {};
  const isNoPoint = (typed: string) => typed.trim() !== '' && parsePoint(typed) === null;
  if (isNoPoint(point)) {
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
    if (isNoPoint(gate.point)) {
      errors[`gatePoint:${gate.key}`] = POINT_RULE;
    }
  }
  return errors;
};

/** No venue is wider than this. */
const MAX_VENUE_KM = 5;
const EARTH_RADIUS_KM = 6371;

const distanceKm = (a: Coordinates, b: Coordinates): number => {
  const [north, east] = [toRadians(b.latitude - a.latitude), toRadians(b.longitude - a.longitude)];
  const haversine =
    Math.sin(north / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(east / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(haversine));
};

/** Gates so far from their venue that something is wrong, mostly the two numbers in the wrong order: kilometres by key. */
export const findDistantGates = ({ point, gates }: PlaceForm): Record<number, number> => {
  const venue = parsePoint(point);
  if (!venue) {
    return {};
  }
  return Object.fromEntries(
    gates.flatMap(({ key, point: typed }) => {
      const gate = parsePoint(typed);
      const kilometres = gate ? distanceKm(venue, gate) : 0;
      return kilometres > MAX_VENUE_KM ? [[key, Math.round(kilometres)]] : [];
    }),
  );
};

/** Only for a form without errors. */
export const toPlaceBody = ({ address, point, gates, gateBySection }: PlaceForm) => {
  return {
    address: address.trim() || null,
    coordinates: parsePoint(point),
    gates: gates.map(({ key, name, note, point: typed }) => ({
      name: name.trim(),
      coordinates: parsePoint(typed),
      note: note.trim() || null,
      sectionIds: Object.entries(gateBySection).flatMap(([id, gateKey]) =>
        gateKey === key ? [id] : [],
      ),
    })),
  };
};
