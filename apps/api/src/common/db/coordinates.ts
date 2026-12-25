import { type AnyColumn, sql } from 'drizzle-orm';
import type { Coordinates } from '@kataar/shared';

/** The point of a venue or a gate in one piece, or null. */
export const coordinatesOf = ({ latitude, longitude }: Record<keyof Coordinates, AnyColumn>) =>
  sql<Coordinates | null>`case when ${latitude} is not null then json_build_object('latitude', ${latitude}, 'longitude', ${longitude}) end`;

/** The other way round, as columns. */
export const pointColumns = (point: Coordinates | null | undefined) => ({
  latitude: point?.latitude ?? null,
  longitude: point?.longitude ?? null,
});
