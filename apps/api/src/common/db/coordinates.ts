import { type AnyColumn, sql } from 'drizzle-orm';
import type { Coordinates } from '@kataar/shared';

export const coordinatesOf = ({ latitude, longitude }: Record<keyof Coordinates, AnyColumn>) =>
  sql<Coordinates | null>`case when ${latitude} is not null then json_build_object('latitude', ${latitude}, 'longitude', ${longitude}) end`;

export const pointColumns = (point: Coordinates | null | undefined) => ({
  latitude: point?.latitude ?? null,
  longitude: point?.longitude ?? null,
});
