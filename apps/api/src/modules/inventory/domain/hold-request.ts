import { sumBy, uniqBy } from 'es-toolkit';
import { HOLD_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type {
  GeneralAdmissionLine,
  HoldRequestInput,
  NormalizedHoldRequest,
} from '@/modules/inventory/types/domain.js';

export const normalizeHoldRequest = (
  input: HoldRequestInput,
  limits: { maxTicketsPerHold: number },
): NormalizedHoldRequest => {
  const seatIds = input.seatIds ?? [];
  const generalAdmission = input.generalAdmission ?? [];

  if (new Set(seatIds).size !== seatIds.length) {
    throw new DomainError(HOLD_ERROR.DUPLICATE_SEAT, 'A seat is listed twice');
  }
  if (uniqBy(generalAdmission, (line) => line.sectionId).length !== generalAdmission.length) {
    throw new DomainError(
      HOLD_ERROR.DUPLICATE_SECTION,
      'A general admission section is listed twice',
    );
  }
  for (const line of generalAdmission) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new DomainError(
        HOLD_ERROR.INVALID_QUANTITY,
        'Quantities are whole numbers of 1 or more',
        { sectionId: line.sectionId },
      );
    }
  }

  const totalTickets = seatIds.length + sumBy(generalAdmission, (line) => line.quantity);
  if (totalTickets === 0) {
    throw new DomainError(HOLD_ERROR.EMPTY, 'A hold needs at least one ticket');
  }
  if (totalTickets > limits.maxTicketsPerHold) {
    throw new DomainError(
      HOLD_ERROR.TOO_MANY_TICKETS,
      `You can take up to ${limits.maxTicketsPerHold} tickets at a time.`,
      { max: limits.maxTicketsPerHold },
    );
  }

  return {
    seatIds: seatIds.toSorted(),
    generalAdmission: generalAdmission.toSorted(bySection),
    totalTickets,
  };
};

const bySection = (a: GeneralAdmissionLine, b: GeneralAdmissionLine) =>
  a.sectionId.localeCompare(b.sectionId);

export const quantitiesBySection = (
  places: { sectionId: string; quantity: number }[],
): GeneralAdmissionLine[] => {
  const placesBySection = Map.groupBy(places, ({ sectionId }) => sectionId);
  return [...placesBySection]
    .map(([sectionId, placesOfSection]) => ({
      sectionId,
      quantity: sumBy(placesOfSection, ({ quantity }) => quantity),
    }))
    .toSorted(bySection);
};
