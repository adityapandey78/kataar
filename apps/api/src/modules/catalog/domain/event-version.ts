import { createHash } from 'node:crypto';
import type { VersionedDetails } from '@/modules/catalog/types/domain.js';

const BATCHES_FIELD = 'batches';

/**
 * Differs after every change that somebody could make to an event, so that nobody writes over what they have not seen. It leaves out what Kataar decides meanwhile, one more
 * date of the series, and that the event is cancelled, because then it cannot be changed.
 * The details that an event does not have are left out too: events from before there were such questions keep the version they had. The order of the fields counts.
 */
export const computeEventVersion = (
  content: object,
  { sectionLimits, video, people, visit }: VersionedDetails,
): string => {
  const hasPeople = people.performers.length + people.sponsors.length > 0;
  const hasVisit = Object.values(visit).some(isAnswered);
  const versioned = {
    ...content,
    ...(sectionLimits.length > 0 && { sectionLimits }),
    ...(video && { video }),
    ...(hasPeople && people),
    ...(hasVisit && visit),
  };
  return createHash('sha256')
    .update(JSON.stringify(versioned, omitEmptyBatches))
    .digest('base64url');
};

/** False is an answer. */
const isAnswered = (answer: unknown): boolean => {
  const isEmptyList = Array.isArray(answer) && answer.length === 0;
  return answer !== null && !isEmptyList;
};

/** The same for a ticket type with one price, which is inside of `ticketTypes`. */
const omitEmptyBatches = (key: string, value: unknown) =>
  key === BATCHES_FIELD && Array.isArray(value) && value.length === 0 ? undefined : value;
