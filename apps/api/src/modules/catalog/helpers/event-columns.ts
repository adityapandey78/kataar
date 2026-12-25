import { differenceInMilliseconds } from 'date-fns';
import type { TicketBatch } from '@kataar/shared';
import { shiftDate } from '@/common/helpers/dates.js';
import { classify, toAgeColumns } from '@/modules/catalog/domain/event-kind.js';
import { validateEventSettings } from '@/modules/catalog/domain/event-settings.js';
import { assertDraftTimesFit } from '@/modules/catalog/domain/event-times.js';
import type { BatchDto, EventDateDto, EventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { definedVisitFields } from '@/modules/catalog/dto/visit.dto.js';
import type { EventTimes } from '@/modules/catalog/types/domain.js';

/** Checks what somebody sent about an event, and gives its row all of it but the capacity, the poster and the video. */
export const toEventColumns = (input: EventDto, now: Date) => {
  const times = toEventTimes(input);
  // Not as defaults of the parameter: a client may also send null for what it leaves open
  const endIsGuess = input.endIsGuess ?? false;
  assertDraftTimesFit(times, endIsGuess, now);
  return {
    venueId: input.venueId,
    name: input.name,
    description: input.description ?? null,
    ...toAgeColumns(input),
    languages: input.languages ?? [],
    terms: input.terms ?? null,
    ...definedVisitFields(input),
    ...classify(input),
    ...times,
    endIsGuess: endIsGuess && times.endsAt !== null,
    waitingRoom: input.waitingRoom ?? false,
    onExplore: input.onExplore ?? true,
    ...validateEventSettings(input),
  };
};

const toEventTimes = (input: EventDto): EventTimes => ({
  startsAt: new Date(input.startsAt),
  endsAt: toDateOrNull(input.endsAt),
  doorsAt: toDateOrNull(input.doorsAt),
  salesOpenAt: toDateOrNull(input.salesOpenAt),
  salesEndAt: toDateOrNull(input.salesEndAt),
});

/** Of one more date of the event. What is left out is as far from its start as on the event itself; null is said, and means none. */
export const toTimesOfNewDate = (
  date: EventDateDto,
  event: Pick<EventTimes, 'startsAt' | 'endsAt' | 'doorsAt' | 'salesEndAt'>,
) => {
  const startsAt = new Date(date.startsAt);
  const daysApartMs = differenceInMilliseconds(startsAt, event.startsAt);
  const ownOrShifted = (own: string | null | undefined, onEvent: Date | null) =>
    own === undefined ? shiftDate(onEvent, daysApartMs) : toDateOrNull(own);
  return {
    startsAt,
    endsAt: ownOrShifted(date.endsAt, event.endsAt),
    doorsAt: ownOrShifted(date.doorsAt, event.doorsAt),
    salesEndAt: ownOrShifted(date.salesEndAt, event.salesEndAt),
  };
};

export const toBatches = (batches: BatchDto[] | null | undefined): TicketBatch[] =>
  (batches ?? []).map(({ name, priceMinor, opensAt, endsAt, quantity = null }) => ({
    name,
    priceMinor,
    opensAt: toDateOrNull(opensAt),
    endsAt: toDateOrNull(endsAt),
    quantity,
  }));

/** Null and not undefined, so that a change can take it away. Whoever sends back what the API answered sends null for what is not there. */
const toDateOrNull = (moment: string | null | undefined) => (moment ? new Date(moment) : null);
