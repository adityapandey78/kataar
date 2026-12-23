import { Injectable, NotFoundException } from '@nestjs/common';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import type { VenueList } from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { venueSeats, venueSections, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { planSeats, type RowSpec, sectionCapacity, type SectionSpec, validateVenueLayout } from '@/modules/catalog/domain/seat-layout.js';
import type { CreateVenueDto, SectionDto } from '@/modules/catalog/dto/create-venue.dto.js';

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
  create(principal: Principal, input: CreateVenueDto) {
    assertCan(principal, 'catalog.write');
    const sections = input.sections.map(toSectionSpec);
    const { capacity } = validateVenueLayout(sections, input.stage);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const venue = oneRow(
        await tx
          .insert(venues)
          .values({ orgId, name: input.name, city: input.city, timezone: input.timezone, capacity, stage: input.stage })
          .returning({ id: venues.id }),
      );

      for (const section of sections) {
        const savedSection = oneRow(
          await tx
            .insert(venueSections)
            .values({ orgId, venueId: venue.id, name: section.name, kind: section.kind, capacity: sectionCapacity(section), placement: section.placement })
            .returning({ id: venueSections.id }),
        );
        if (section.kind === 'reserved') await insertSeats(tx, orgId, savedSection.id, section.rows);
      }

      await this.audit.record(tx, orgId, {
        actor: auditActorFor(principal),
        action: 'venue.created',
        target: { type: 'venue', id: venue.id },
        metadata: { capacity },
      });
      return findVenue(tx, venue.id);
    });
  }

  // ponytail: the newest 100 venues, no paging; add a cursor when an organizer has more.
  list(orgId: string): Promise<VenueList> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const found = await tx
        .select({ id: venues.id, name: venues.name, city: venues.city, timezone: venues.timezone, capacity: venues.capacity })
        .from(venues)
        .orderBy(desc(venues.id))
        .limit(LISTED_VENUES);
      const sections = await tx
        .select({ venueId: venueSections.venueId, id: venueSections.id, name: venueSections.name, kind: venueSections.kind, capacity: venueSections.capacity })
        .from(venueSections)
        .where(inArray(venueSections.venueId, found.map(({ id }) => id)))
        .orderBy(asc(venueSections.id));
      const byVenue = Map.groupBy(sections, ({ venueId }) => venueId);
      return { venues: found.map((venue) => ({ ...venue, sections: (byVenue.get(venue.id) ?? []).map(({ venueId: _venueId, ...section }) => section) })) };
    });
  }

  get(orgId: string, venueId: string) {
    return this.tenantDb.withTenant(orgId, (tx) => findVenue(tx, venueId));
  }
}

/** Reads a venue inside the caller's tenant transaction; row-level security hides other organizations' venues. */
export async function findVenue(tx: Tx, venueId: string) {
  const [venue] = await tx
    .select({ id: venues.id, name: venues.name, city: venues.city, timezone: venues.timezone, capacity: venues.capacity, stage: venues.stage, createdAt: venues.createdAt })
    .from(venues)
    .where(eq(venues.id, venueId));
  if (!venue) throw new NotFoundException('Venue not found');

  const sections = await tx
    .select({ id: venueSections.id, name: venueSections.name, kind: venueSections.kind, capacity: venueSections.capacity, placement: venueSections.placement })
    .from(venueSections)
    .where(eq(venueSections.venueId, venueId))
    .orderBy(venueSections.id);
  return { ...venue, sections };
}

function toSectionSpec(section: SectionDto): SectionSpec {
  const { name, placement } = section;
  switch (section.kind) {
    case 'reserved':
      return { name, placement, kind: 'reserved', rows: section.rows ?? [] };
    case 'general_admission':
      return { name, placement, kind: 'general_admission', capacity: section.capacity ?? 0 };
  }
}

async function insertSeats(tx: Tx, orgId: string, sectionId: string, rows: RowSpec[]) {
  const seats = planSeats(rows).map((seat) => ({ orgId, sectionId, ...seat }));
  for (let start = 0; start < seats.length; start += SEATS_PER_INSERT) {
    await tx.insert(venueSeats).values(seats.slice(start, start + SEATS_PER_INSERT));
  }
}
