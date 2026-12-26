import { VENUE_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { GateSpec } from '@/modules/catalog/types/domain.js';

/** Every gate has a name of its own, and a section has one way in at most: a ticket names one gate. */
export const validateGates = (venueSectionIds: string[], gates: GateSpec[]): void => {
  const names = new Set<string>();
  for (const { name } of gates) {
    const normalizedName = name.trim().toLowerCase();
    if (names.has(normalizedName)) {
      throw new DomainError(VENUE_ERROR.DUPLICATE_GATE, `Two gates are called "${name.trim()}"`);
    }
    names.add(normalizedName);
  }

  const venueSections = new Set(venueSectionIds);
  const sectionsWithGate = new Set<string>();
  for (const sectionId of gates.flatMap(({ sectionIds }) => sectionIds)) {
    if (!venueSections.has(sectionId)) {
      throw new DomainError(
        VENUE_ERROR.UNKNOWN_SECTION,
        `Section ${sectionId} is not part of this venue`,
        { sectionId },
      );
    }
    if (sectionsWithGate.has(sectionId)) {
      throw new DomainError(VENUE_ERROR.SECTION_TWO_GATES, 'A section has one gate at most', {
        sectionId,
      });
    }
    sectionsWithGate.add(sectionId);
  }
};
