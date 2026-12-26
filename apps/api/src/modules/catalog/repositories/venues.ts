import { asc, eq, inArray, sql } from 'drizzle-orm';
import { SECTION_KIND, type VenueDetails } from '@kataar/shared';
import { coordinatesOf, pointColumns } from '@/common/db/coordinates.js';
import { oneRow } from '@/common/db/db.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { venueGates, venueSeats, venueSections, venues } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { planSeats, sectionCapacity } from '@/modules/catalog/domain/seat-layout.js';
import type { GateDto } from '@/modules/catalog/dto/change-place.dto.js';
import type { RowSpec, SectionSpec } from '@/modules/catalog/types/domain.js';

/** Postgres allows 65,535 parameters per statement; 4 columns x 5,000 seats stays well under it. */
const SEATS_PER_INSERT = 5_000;

/** Two changes must not end up mixed. The second is refused, not queued: each one waiting would keep a connection from the sales. */
export const lockVenue = async (tx: Tx, venueId: string): Promise<VenueDetails> => {
  await tx
    .select({ id: venues.id })
    .from(venues)
    .where(eq(venues.id, venueId))
    .for('no key update', { noWait: true });
  return findVenueDetails(tx, venueId);
};

/** Reads a venue inside the caller's tenant transaction; row-level security hides other organizations' venues. */
export const findVenue = async (tx: Tx, venueId: string) => {
  const venue = firstOrNotFound(
    await tx
      .select({
        id: venues.id,
        name: venues.name,
        city: venues.city,
        address: venues.address,
        coordinates: coordinatesOf(venues),
        timezone: venues.timezone,
        capacity: venues.capacity,
        stage: venues.stage,
        createdAt: venues.createdAt,
      })
      .from(venues)
      .where(eq(venues.id, venueId)),
    'Venue',
  );
  const sections = await tx
    .select({
      id: venueSections.id,
      name: venueSections.name,
      kind: venueSections.kind,
      capacity: venueSections.capacity,
      placement: venueSections.placement,
    })
    .from(venueSections)
    .where(eq(venueSections.venueId, venueId))
    .orderBy(venueSections.id);
  return { ...venue, sections };
};

export const findVenueDetails = async (tx: Tx, venueId: string): Promise<VenueDetails> => {
  const venue = await findVenue(tx, venueId);
  const rows = await findRows(
    tx,
    venue.sections.map(({ id }) => id),
  );
  const gates = await findGates(tx, venueId);
  const rowsBySection = Map.groupBy(rows, ({ sectionId }) => sectionId);
  return {
    ...venue,
    gates,
    sections: venue.sections.map((section) => ({
      ...section,
      rows: (rowsBySection.get(section.id) ?? []).map(({ label, seats }) => ({ label, seats })),
    })),
  };
};

const findRows = (tx: Tx, sectionIds: string[]) =>
  tx
    .select({
      sectionId: venueSeats.sectionId,
      label: venueSeats.rowLabel,
      seats: sql<number>`count(*)`.mapWith(Number),
    })
    .from(venueSeats)
    .where(inArray(venueSeats.sectionId, sectionIds))
    .groupBy(venueSeats.sectionId, venueSeats.rowLabel)
    .orderBy(sql`min(${venueSeats.id}::text)`);

const findGates = (tx: Tx, venueId: string) =>
  tx
    .select({
      id: venueGates.id,
      name: venueGates.name,
      coordinates: coordinatesOf(venueGates),
      note: venueGates.note,
      sectionIds: sql<
        string[]
      >`coalesce(array_agg(${venueSections.id}::text order by ${venueSections.id}) filter (where ${venueSections.id} is not null), '{}')`,
    })
    .from(venueGates)
    .leftJoin(venueSections, eq(venueSections.gateId, venueGates.id))
    .where(eq(venueGates.venueId, venueId))
    .groupBy(venueGates.id)
    .orderBy(asc(venueGates.id));

export const insertSections = async (
  tx: Tx,
  { orgId, venueId }: { orgId: string; venueId: string },
  sections: SectionSpec[],
): Promise<void> => {
  for (const section of sections) {
    const { id: sectionId } = oneRow(
      await tx
        .insert(venueSections)
        .values({
          orgId,
          venueId,
          name: section.name,
          kind: section.kind,
          capacity: sectionCapacity(section),
          placement: section.placement,
        })
        .returning({ id: venueSections.id }),
    );
    if (section.kind === SECTION_KIND.RESERVED) {
      await insertSeats(tx, orgId, sectionId, section.rows);
    }
  }
};

const insertSeats = async (
  tx: Tx,
  orgId: string,
  sectionId: string,
  rows: RowSpec[],
): Promise<void> => {
  const seats = planSeats(rows).map((seat) => ({ orgId, sectionId, ...seat }));
  for (let start = 0; start < seats.length; start += SEATS_PER_INSERT) {
    await tx.insert(venueSeats).values(seats.slice(start, start + SEATS_PER_INSERT));
  }
};

export const replaceGates = async (
  tx: Tx,
  { orgId, venueId }: { orgId: string; venueId: string },
  gates: GateDto[],
): Promise<void> => {
  // Takes them from their sections as well
  await tx.delete(venueGates).where(eq(venueGates.venueId, venueId));
  for (const { name, coordinates, note, sectionIds } of gates) {
    const { id: gateId } = oneRow(
      await tx
        .insert(venueGates)
        .values({ orgId, venueId, name, ...pointColumns(coordinates), note })
        .returning({ id: venueGates.id }),
    );
    if (sectionIds.length > 0) {
      await tx.update(venueSections).set({ gateId }).where(inArray(venueSections.id, sectionIds));
    }
  }
};
