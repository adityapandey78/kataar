import { VENUE_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';

export interface GateSpec {
  name: string;
  sectionIds: string[];
}

/** Every gate has a name of its own, and a section has one way in at most: a ticket names one gate. */
export const validateGates = (venueSectionIds: string[], gates: GateSpec[]): void => {
  const names = new Set<string>();
  for (const { name } of gates) {
    const key = name.trim().toLowerCase();
    if (names.has(key)) {
      throw new DomainError(VENUE_ERROR.DUPLICATE_GATE, `Two gates are called "${name.trim()}"`);
    }
    names.add(key);
  }
  const known = new Set(venueSectionIds);
  const taken = new Set<string>();
  for (const sectionId of gates.flatMap(({ sectionIds }) => sectionIds)) {
    if (!known.has(sectionId)) {
      throw new DomainError(
        VENUE_ERROR.UNKNOWN_SECTION,
        `Section ${sectionId} is not part of this venue`,
        { sectionId },
      );
    }
    if (taken.has(sectionId)) {
      throw new DomainError(VENUE_ERROR.SECTION_TWO_GATES, 'A section has one gate at most', {
        sectionId,
      });
    }
    taken.add(sectionId);
  }
};
