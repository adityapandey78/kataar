import { Injectable } from '@nestjs/common';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_TARGET_TYPE,
  PERMISSION,
  SECTION_KIND,
  type VenueDetails,
  type VenueList,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { pointColumns } from '@/common/db/coordinates.js';
import { oneRow } from '@/common/db/db.js';
import { venueSections, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { placeSections, validateVenueLayout } from '@/modules/catalog/domain/seat-layout.js';
import { validateGates } from '@/modules/catalog/domain/venue-gates.js';
import type { ChangeMapDto } from '@/modules/catalog/dto/change-map.dto.js';
import type { ChangePlaceDto } from '@/modules/catalog/dto/change-place.dto.js';
import type { CreateVenueDto, SectionDto } from '@/modules/catalog/dto/create-venue.dto.js';
import {
  findVenueDetails,
  insertSections,
  lockVenue,
  replaceGates,
} from '@/modules/catalog/repositories/venues.js';
import type { SectionSpec } from '@/modules/catalog/types/domain.js';
import type { VenueAction } from '@/modules/catalog/types/services.js';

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
      const { id: venueId } = oneRow(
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
      await insertSections(tx, { orgId, venueId }, sections);
      await this.record(tx, principal, AUDIT_ACTION.VENUE_CREATED, venueId, { capacity });
      return findVenueDetails(tx, venueId);
    });
  }

  /** Moves the sections and the stage, also while events there are on sale: every seat stays the same seat. No sections and no stage: no map. */
  changeMap(principal: Principal, venueId: string, input: ChangeMapDto): Promise<VenueDetails> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const stage = input.stage ?? null;
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const venue = await lockVenue(tx, venueId);
      const sections = placeSections(venue.sections, input.sections, stage);

      await tx.update(venues).set({ stage }).where(eq(venues.id, venueId));
      for (const { id, placement } of sections) {
        await tx.update(venueSections).set({ placement }).where(eq(venueSections.id, id));
      }
      await this.record(tx, principal, AUDIT_ACTION.VENUE_MAP_CHANGED, venueId);
      return { ...venue, stage, sections };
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
      await replaceGates(tx, { orgId, venueId }, gates);
      await this.record(tx, principal, AUDIT_ACTION.VENUE_PLACE_CHANGED, venueId);
      return findVenueDetails(tx, venueId);
    });
  }

  // ponytail: the newest 100 venues, no paging; add a cursor when an organizer has more.
  list(orgId: string): Promise<VenueList> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const newestVenues = await tx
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
      const venueIds = newestVenues.map(({ id }) => id);
      const allSections = await tx
        .select({
          venueId: venueSections.venueId,
          id: venueSections.id,
          name: venueSections.name,
          kind: venueSections.kind,
          capacity: venueSections.capacity,
          placement: venueSections.placement,
        })
        .from(venueSections)
        .where(inArray(venueSections.venueId, venueIds))
        .orderBy(asc(venueSections.id));

      const sectionsByVenue = Map.groupBy(allSections, ({ venueId }) => venueId);
      return {
        venues: newestVenues.map((venue) => {
          const sections = sectionsByVenue.get(venue.id) ?? [];
          return {
            ...venue,
            hasMap: sections.some(({ placement }) => placement !== null),
            sections: sections.map(({ id, name, kind, capacity }) => ({
              id,
              name,
              kind,
              capacity,
            })),
          };
        }),
      };
    });
  }

  get(orgId: string, venueId: string): Promise<VenueDetails> {
    return this.tenantDb.withTenant(orgId, (tx) => findVenueDetails(tx, venueId));
  }

  private record(
    tx: Tx,
    principal: Principal,
    action: VenueAction,
    venueId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(tx, principal.orgId, {
      actor: auditActorFor(principal),
      action,
      target: { type: AUDIT_TARGET_TYPE.VENUE, id: venueId },
      metadata,
    });
  }
}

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
