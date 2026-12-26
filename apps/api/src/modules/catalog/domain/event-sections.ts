import { sumBy } from 'es-toolkit';
import { EVENT_ERROR, SECTION_KIND, type SectionKind } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { SectionLimit, TicketTypeSpec } from '@/modules/catalog/types/domain.js';

/** Every section of the venue must be sold under exactly one ticket type, and all prices share one currency. */
export const validateTicketTypes = (
  venueSectionIds: string[],
  ticketTypes: TicketTypeSpec[],
): void => {
  if (ticketTypes.length === 0) {
    throw new DomainError(EVENT_ERROR.NO_TICKET_TYPES, 'An event needs at least one ticket type');
  }
  assertNamesAndPricesAreValid(ticketTypes);
  assertOneCurrency(ticketTypes);
  assertEachSectionHasOneType(venueSectionIds, ticketTypes);
};

const assertNamesAndPricesAreValid = (ticketTypes: TicketTypeSpec[]): void => {
  const seenNames = new Set<string>();
  for (const type of ticketTypes) {
    const name = type.name.trim().toLowerCase();
    if (seenNames.has(name)) {
      throw new DomainError(
        EVENT_ERROR.DUPLICATE_TICKET_TYPE,
        `Ticket type "${type.name.trim()}" appears twice`,
      );
    }
    seenNames.add(name);
    validatePrice(type);
  }
};

const validatePrice = (type: TicketTypeSpec): void => {
  if (!Number.isSafeInteger(type.priceMinor) || type.priceMinor < 0) {
    throw new DomainError(
      EVENT_ERROR.INVALID_PRICE,
      `Ticket type "${type.name}" needs a whole, non-negative price in minor units`,
    );
  }
  if (!/^[A-Z]{3}$/.test(type.currency)) {
    throw new DomainError(
      EVENT_ERROR.INVALID_CURRENCY,
      `Ticket type "${type.name}" needs an ISO 4217 currency code`,
    );
  }
  if (type.sectionIds.length === 0) {
    throw new DomainError(
      EVENT_ERROR.TICKET_TYPE_WITHOUT_SECTIONS,
      `Ticket type "${type.name}" covers no sections`,
    );
  }
};

const assertOneCurrency = (ticketTypes: TicketTypeSpec[]): void => {
  const currencies = new Set(ticketTypes.map(({ currency }) => currency));
  if (currencies.size > 1) {
    throw new DomainError(
      EVENT_ERROR.MIXED_CURRENCIES,
      'All ticket types of an event use one currency',
    );
  }
};

const assertEachSectionHasOneType = (
  venueSectionIds: string[],
  ticketTypes: TicketTypeSpec[],
): void => {
  const venueSections = new Set(venueSectionIds);
  const pricedSections = new Set<string>();
  for (const sectionId of ticketTypes.flatMap((type) => type.sectionIds)) {
    if (!venueSections.has(sectionId)) {
      throw unknownSectionError(sectionId);
    }
    if (pricedSections.has(sectionId)) {
      throw new DomainError(
        EVENT_ERROR.SECTION_ASSIGNED_TWICE,
        `Section ${sectionId} has two ticket types`,
        { sectionId },
      );
    }
    pricedSections.add(sectionId);
  }

  const unpricedSections = venueSectionIds.filter((id) => !pricedSections.has(id));
  if (unpricedSections.length > 0) {
    throw new DomainError(EVENT_ERROR.SECTION_UNASSIGNED, 'Every section needs a ticket type', {
      sectionIds: unpricedSections,
    });
  }
};

/** Where fewer places are sold than there are: the rest is for guests, or for whoever has a pass. `capacity` is what the event sells in all, or null for the whole venue. */
export const resolveSectionLimits = (
  sections: { id: string; kind: SectionKind; capacity: number }[],
  requested: SectionLimit[],
): { limits: SectionLimit[]; capacity: number | null } => {
  if (new Set(requested.map(({ sectionId }) => sectionId)).size < requested.length) {
    throw new DomainError(
      EVENT_ERROR.SECTION_LIMITED_TWICE,
      'One section has two limits. Send one for each.',
    );
  }
  const limits = requested.filter(({ sectionId, places }) => {
    const section = sections.find(({ id }) => id === sectionId);
    if (!section) {
      throw unknownSectionError(sectionId);
    }
    assertCanLimit(section, places);
    return places < section.capacity;
  });
  if (limits.length === 0) {
    return { limits, capacity: null };
  }

  const limitOf = new Map(limits.map(({ sectionId, places }) => [sectionId, places]));
  return { limits, capacity: sumBy(sections, ({ id, capacity }) => limitOf.get(id) ?? capacity) };
};

const assertCanLimit = (section: { kind: SectionKind; capacity: number }, places: number): void => {
  if (section.kind !== SECTION_KIND.GENERAL_ADMISSION) {
    throw new DomainError(
      EVENT_ERROR.LIMIT_NOT_STANDING,
      'Seats are sold one by one, so only a standing section can sell fewer places than it has.',
    );
  }
  if (places > section.capacity) {
    throw new DomainError(
      EVENT_ERROR.LIMIT_TOO_HIGH,
      `This section has ${section.capacity} places. Sell as many or fewer.`,
    );
  }
};

const unknownSectionError = (sectionId: string): DomainError =>
  new DomainError(EVENT_ERROR.UNKNOWN_SECTION, `Section ${sectionId} is not part of this venue`, {
    sectionId,
  });
