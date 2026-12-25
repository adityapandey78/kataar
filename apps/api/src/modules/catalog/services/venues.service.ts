import { Injectable } from '@nestjs/common';
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_TARGET_TYPE,
  PERMISSION,
  SECTION_KIND,
  VENUE_ERROR,
  type VenueDetails,
  type VenueList,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { coordinatesOf, pointColumns } from '@/common/db/coordinates.js';
import { oneRow } from '@/common/db/db.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { venueGates, venueSeats, venueSections, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { DomainError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  planSeats,
  sectionCapacity,
  validateMap,
  validateVenueLayout,
} from '@/modules/catalog/domain/seat-layout.js';
import { validateGates } from '@/modules/catalog/domain/venue-gates.js';
import type { ChangeMapDto } from '@/modules/catalog/dto/change-map.dto.js';
import type { ChangePlaceDto } from '@/modules/catalog/dto/change-place.dto.js';
import type { CreateVenueDto, SectionDto } from '@/modules/catalog/dto/create-venue.dto.js';
import type { RowSpec, SectionSpec } from '@/modules/catalog/types/domain.js';

/** Postgres allows 65,535 parameters per statement; 4 columns x 5,000 seats stays well under it. */
const SEATS_PER_INSERT = 5_000;
const LISTED_VENUES = 100;

@Injectable()
export class VenuesService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
  ) {}

  // ponytail: a whole venue is written in one transaction (up to 200k seats, a few seconds); move large imports to a
  // background job when organizers upload venues bigger than that.
  create(principal: Principal, input: CreateVenueDto): Promise<VenueDetails> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const sections = input.sections.map(toSectionSpec);
    const { capacity } = validateVenueLayout(sections, input.stage);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const venue = oneRow(
        await tx
          .insert(venues)
          .values({
            orgId,
            name: input.name,
            city: input.city,
            address: input.address,
            ...pointColumns(input.coordinates),
            timezone: input.timezone,
            capacity,
            stage: input.stage,
          })
          .returning({ id: venues.id }),
      );

      for (const section of sections) {
        const savedSection = oneRow(
          await tx
            .insert(venueSections)
            .values({
              orgId,
              venueId: venue.id,
              name: section.name,
              kind: section.kind,
              capacity: sectionCapacity(section),
              placement: section.placement,
            })
            .returning({ id: venueSections.id }),
        );
        if (section.kind === SECTION_KIND.RESERVED) {
          await insertSeats(tx, orgId, savedSection.id, section.rows);
        }
      }

      await this.audit.record(tx, orgId, {
        actor: auditActorFor(principal),
        action: AUDIT_ACTION.VENUE_CREATED,
        target: { type: AUDIT_TARGET_TYPE.VENUE, id: venue.id },
        metadata: { capacity },
      });
      return venueDetails(tx, venue.id);
    });
  }

  /** Moves the sections and the stage, also while events there are on sale: every seat stays the same seat. No sections and no stage: no map. */
  changeMap(
    principal: Principal,
    venueId: string,
    { sections, stage }: ChangeMapDto,
  ): Promise<VenueDetails> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { orgId } = principal;
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const venue = await lockVenue(tx, venueId);
      const placements = new Map(sections.map(({ id, placement }) => [id, placement]));
      const known = new Set(venue.sections.map(({ id }) => id));
      if (placements.size < sections.length || sections.some(({ id }) => !known.has(id))) {
        throw new DomainError(
          VENUE_ERROR.UNKNOWN_SECTION,
          'Name each section of this venue once, and no others',
        );
      }
      validateMap(
        venue.sections.map((section) => ({ ...section, placement: placements.get(section.id) })),
        stage,
      );

      await tx
        .update(venues)
        .set({ stage: stage ?? null })
        .where(eq(venues.id, venueId));
      for (const { id } of venue.sections) {
        await tx
          .update(venueSections)
          .set({ placement: placements.get(id) ?? null })
          .where(eq(venueSections.id, id));
      }
      await this.audit.record(tx, orgId, {
        actor: auditActorFor(principal),
        action: AUDIT_ACTION.VENUE_MAP_CHANGED,
        target: { type: AUDIT_TARGET_TYPE.VENUE, id: venueId },
      });
      return {
        ...venue,
        stage: stage ?? null,
        sections: venue.sections.map((section) => ({
          ...section,
          placement: placements.get(section.id) ?? null,
        })),
      };
    });
  }

  /** The address, the point on the map and the gates, all replaced at once, also while events there are on sale. */
  // ponytail: of two people who change it at once the later one wins, whole; take the version it should replace, as for events, when a venue has several people looking after it.
  changePlace(
    principal: Principal,
    venueId: string,
    { address, coordinates, gates }: ChangePlaceDto,
  ): Promise<VenueDetails> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { orgId } = principal;
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const venue = await lockVenue(tx, venueId);
      validateGates(
        venue.sections.map(({ id }) => id),
        gates,
      );

      await tx
        .update(venues)
        .set({ address, ...pointColumns(coordinates) })
        .where(eq(venues.id, venueId));
      // Takes them from their sections as well
      await tx.delete(venueGates).where(eq(venueGates.venueId, venueId));
      for (const { name, coordinates: point, note, sectionIds } of gates) {
        const gate = oneRow(
          await tx
            .insert(venueGates)
            .values({ orgId, venueId, name, ...pointColumns(point), note })
            .returning({ id: venueGates.id }),
        );
        if (sectionIds.length > 0) {
          await tx
            .update(venueSections)
            .set({ gateId: gate.id })
            .where(inArray(venueSections.id, sectionIds));
        }
      }
      await this.audit.record(tx, orgId, {
        actor: auditActorFor(principal),
        action: AUDIT_ACTION.VENUE_PLACE_CHANGED,
        target: { type: AUDIT_TARGET_TYPE.VENUE, id: venueId },
      });
      return venueDetails(tx, venueId);
    });
  }

  // ponytail: the newest 100 venues, no paging; add a cursor when an organizer has more.
  list(orgId: string): Promise<VenueList> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const found = await tx
        .select({
          id: venues.id,
          name: venues.name,
          city: venues.city,
          address: venues.address,
          timezone: venues.timezone,
          capacity: venues.capacity,
        })
        .from(venues)
        .orderBy(desc(venues.id))
        .limit(LISTED_VENUES);
      const sections = await tx
        .select({
          venueId: venueSections.venueId,
          id: venueSections.id,
          name: venueSections.name,
          kind: venueSections.kind,
          capacity: venueSections.capacity,
          placement: venueSections.placement,
        })
        .from(venueSections)
        .where(
          inArray(
            venueSections.venueId,
            found.map(({ id }) => id),
          ),
        )
        .orderBy(asc(venueSections.id));
      const byVenue = Map.groupBy(sections, ({ venueId }) => venueId);
      return {
        venues: found.map((venue) => {
          const own = byVenue.get(venue.id) ?? [];
          return {
            ...venue,
            hasMap: own.some(({ placement }) => placement !== null),
            sections: own.map(({ id, name, kind, capacity }) => ({ id, name, kind, capacity })),
          };
        }),
      };
    });
  }

  get(orgId: string, venueId: string): Promise<VenueDetails> {
    return this.tenantDb.withTenant(orgId, (tx) => venueDetails(tx, venueId));
  }
}

/** Two changes must not end up mixed. The second is refused, not queued: each one waiting would keep a connection from the sales. */
const lockVenue = async (tx: Tx, venueId: string): Promise<VenueDetails> => {
  await tx
    .select({ id: venues.id })
    .from(venues)
    .where(eq(venues.id, venueId))
    .for('no key update', { noWait: true });
  return venueDetails(tx, venueId);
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

const venueDetails = async (tx: Tx, venueId: string): Promise<VenueDetails> => {
  const venue = await findVenue(tx, venueId);
  const rows = await tx
    .select({
      sectionId: venueSeats.sectionId,
      label: venueSeats.rowLabel,
      seats: sql<number>`count(*)`.mapWith(Number),
    })
    .from(venueSeats)
    .where(
      inArray(
        venueSeats.sectionId,
        venue.sections.map(({ id }) => id),
      ),
    )
    .groupBy(venueSeats.sectionId, venueSeats.rowLabel)
    .orderBy(sql`min(${venueSeats.id}::text)`);
  const bySection = Map.groupBy(rows, ({ sectionId }) => sectionId);
  const gates = await tx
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
  return {
    ...venue,
    gates,
    sections: venue.sections.map((section) => ({
      ...section,
      rows: (bySection.get(section.id) ?? []).map(({ label, seats }) => ({ label, seats })),
    })),
  };
};

const toSectionSpec = (section: SectionDto): SectionSpec => {
  const { name, placement } = section;
  switch (section.kind) {
    case SECTION_KIND.RESERVED:
      return { name, placement, kind: SECTION_KIND.RESERVED, rows: section.rows ?? [] };
    case SECTION_KIND.GENERAL_ADMISSION:
      return {
        name,
        placement,
        kind: SECTION_KIND.GENERAL_ADMISSION,
        capacity: section.capacity ?? 0,
      };
  }
};

const insertSeats = async (tx: Tx, orgId: string, sectionId: string, rows: RowSpec[]) => {
  const seats = planSeats(rows).map((seat) => ({ orgId, sectionId, ...seat }));
  for (let start = 0; start < seats.length; start += SEATS_PER_INSERT) {
    await tx.insert(venueSeats).values(seats.slice(start, start + SEATS_PER_INSERT));
  }
};
