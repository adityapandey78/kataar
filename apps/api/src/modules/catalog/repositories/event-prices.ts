import { sql } from 'drizzle-orm';
import { oneRow } from '@/common/db/db.js';
import { eventSections, ticketTypes } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import type { EventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { toBatches } from '@/modules/catalog/helpers/event-columns.js';
import type { SectionLimit } from '@/modules/catalog/types/domain.js';
import { copyBatches, insertBatches } from '@/modules/inventory/services/set-batches.js';

/** The ticket types of an event, each with its sections and batches. */
export const insertPrices = async (
  tx: Tx,
  { orgId, eventId }: { orgId: string; eventId: string },
  types: EventDto['ticketTypes'],
  limits: SectionLimit[],
): Promise<void> => {
  const limitOf = new Map(limits.map(({ sectionId, places }) => [sectionId, places]));
  for (const { name, priceMinor, currency, sectionIds, batches } of types) {
    const { id: ticketTypeId } = oneRow(
      await tx
        .insert(ticketTypes)
        .values({ orgId, eventId, name, priceMinor, currency })
        .returning({ id: ticketTypes.id }),
    );
    await tx.insert(eventSections).values(
      sectionIds.map((sectionId) => ({
        orgId,
        eventId,
        sectionId,
        ticketTypeId,
        places: limitOf.get(sectionId) ?? null,
      })),
    );
    await insertBatches(tx, { orgId, eventId, ticketTypeId }, toBatches(batches));
  }
};

/** A few statements, however many dates there are. A ticket type's name is unique in its event. */
export const copyPrices = async (tx: Tx, fromId: string, toIds: string[]): Promise<void> => {
  if (toIds.length === 0) {
    return;
  }
  await tx.execute(sql`
    insert into ticket_types (org_id, event_id, name, price_minor, currency)
    select type.org_id, date.id, type.name, type.price_minor, type.currency
    from ticket_types type cross join unnest(${sql.param(toIds)}::uuid[]) date (id)
    where type.event_id = ${fromId}
    order by date.id, type.id`);
  await tx.execute(sql`
    insert into event_sections (org_id, event_id, section_id, ticket_type_id, places)
    select priced.org_id, copy.event_id, priced.section_id, copy.id, priced.places
    from event_sections priced
    join ticket_types type on type.id = priced.ticket_type_id
    join ticket_types copy on copy.name = type.name and copy.event_id = any(${sql.param(toIds)}::uuid[])
    where priced.event_id = ${fromId}`);
  await copyBatches(tx, fromId, toIds);
};
