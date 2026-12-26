import { BOOKING_FEE } from '@/common/constants/booking-fee';
import { BATCH_PHASE } from '@/common/constants/progress';
import { priceColours } from '@/common/helpers/price-colours';
import { SectionRow } from '@/modules/event/components/section-row';
import { formatTicketLimits } from '@/modules/event/helpers/selection';
import type { SectionListProps } from '@/modules/event/types/components';

export const SectionList = ({
  event,
  batches,
  availability,
  quantities,
  selection,
  busy,
  canChoose,
  isClosed,
  isAvailabilityKnown,
  onOpenSection,
  onQuantity,
}: SectionListProps) => {
  const mapColours = event.hasMap ? priceColours(event.sections) : {};
  const hasBookingFee = event.sections.some(({ bookingFeeMinor }) => bookingFeeMinor > 0);
  const findOpenBatchName = (ticketTypeId: string) =>
    batches
      .find((list) => list.ticketTypeId === ticketTypeId)
      ?.lines.find(({ phase }) => phase === BATCH_PHASE.OPEN)?.name;
  return (
    <>
      <ul>
        {event.sections.map((section) => (
          <SectionRow
            key={section.id}
            section={section}
            colour={mapColours[section.id]}
            batchName={findOpenBatchName(section.ticketTypeId)}
            left={availability[section.id]?.left ?? null}
            isLoading={availability[section.id]?.isLoading ?? false}
            quantity={quantities[section.id] ?? 0}
            ticketsUntilLimit={event.maxTicketsPerHold - selection.count}
            busy={busy}
            canChoose={canChoose}
            isClosed={isClosed}
            isAvailabilityKnown={isAvailabilityKnown}
            onOpenSection={onOpenSection}
            onQuantity={onQuantity}
          />
        ))}
      </ul>
      {hasBookingFee && (
        <p className="mt-4 text-[0.9375rem] text-mute">
          Prices include a {BOOKING_FEE} booking fee and GST. Nothing is added later.
        </p>
      )}
      {canChoose && (
        <p className={`${hasBookingFee ? 'mt-1' : 'mt-4'} text-[0.9375rem] text-faint`}>
          {formatTicketLimits(event)}
        </p>
      )}
    </>
  );
};
