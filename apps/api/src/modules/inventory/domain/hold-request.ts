import { HOLD_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';

export interface GeneralAdmissionLine {
  sectionId: string;
  quantity: number;
}

export interface HoldRequestInput {
  seatIds?: string[];
  generalAdmission?: GeneralAdmissionLine[];
}

export interface NormalizedHoldRequest {
  /** Sorted, so every transaction locks seat rows in the same order. */
  seatIds: string[];
  /** By section id, for the same reason: two buyers who name the same sections in opposite order would stop each other. */
  generalAdmission: GeneralAdmissionLine[];
  totalTickets: number;
}

export const normalizeHoldRequest = (
  input: HoldRequestInput,
  limits: { maxTicketsPerHold: number },
): NormalizedHoldRequest => {
  const seatIds = input.seatIds ?? [];
  const generalAdmission = input.generalAdmission ?? [];

  if (new Set(seatIds).size !== seatIds.length) {
    throw new DomainError(HOLD_ERROR.DUPLICATE_SEAT, 'A seat is listed twice');
  }
  if (new Set(generalAdmission.map((g) => g.sectionId)).size !== generalAdmission.length) {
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
        {
          sectionId: line.sectionId,
        },
      );
    }
  }

  const totalTickets = seatIds.length + generalAdmission.reduce((sum, g) => sum + g.quantity, 0);
  if (totalTickets === 0) {
    throw new DomainError(HOLD_ERROR.EMPTY, 'A hold needs at least one ticket');
  }
  if (totalTickets > limits.maxTicketsPerHold) {
    throw new DomainError(
      HOLD_ERROR.TOO_MANY_TICKETS,
      `You can take up to ${limits.maxTicketsPerHold} tickets at a time.`,
      {
        max: limits.maxTicketsPerHold,
      },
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

export const quantitiesBySection = (items: { sectionId: string; quantity: number }[]) => {
  const totals = new Map<string, number>();
  for (const item of items) {
    totals.set(item.sectionId, (totals.get(item.sectionId) ?? 0) + item.quantity);
  }
  return [...totals].map(([sectionId, quantity]) => ({ sectionId, quantity })).toSorted(bySection);
};
