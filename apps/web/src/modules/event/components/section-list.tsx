import { SECTION_KIND } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Strokes } from '@/common/components/strokes';
import { BOOKING_FEE } from '@/common/constants/booking-fee';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { BATCH_PHASE } from '@/common/constants/progress';
import { answerPress } from '@/common/helpers/early-press';
import { formatPrice, plural } from '@/common/helpers/format';
import { priceColours } from '@/common/helpers/price-colours';
import type { EventSection } from '@/common/types/event';
import { Stepper } from '@/modules/event/components/stepper';
import { mostInWords } from '@/modules/event/helpers/selection';
import type { EventScreenProps } from '@/modules/event/types';

const FEW = 20;

type Props = Pick<
  EventScreenProps,
  | 'event'
  | 'batches'
  | 'availability'
  | 'quantities'
  | 'selection'
  | 'busy'
  | 'onOpenSection'
  | 'onQuantity'
> & {
  canChoose: boolean;
  closed: boolean;
  /** Whether it is known which places are free. For someone in the waiting room it is not. */
  known: boolean;
};

export const SectionList = ({
  event,
  batches,
  availability,
  quantities,
  selection,
  busy,
  canChoose,
  closed,
  known,
  onOpenSection,
  onQuantity,
}: Props) => {
  const colours = event.hasMap && priceColours(event.sections); // the map's legend
  const roomLeft = event.maxTicketsPerHold - selection.count;
  const feePaid = event.sections.some(({ bookingFeeMinor }) => bookingFeeMinor > 0);
  const openBatch = ({ ticketTypeId }: EventSection) =>
    batches
      .find((list) => list.ticketTypeId === ticketTypeId)
      ?.lines.find(({ is }) => is === BATCH_PHASE.OPEN)?.name;
  return (
    <>
      <ul>
        {event.sections.map((section) => {
          const { left = null, coming = false } = availability[section.id] ?? {};
          const quantity = quantities[section.id] ?? 0;
          const gone = left === 0 && quantity === 0;
          const quiet = gone || closed;
          return (
            <li
              key={section.id}
              id={`section-${section.id}`}
              className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-4 border-b border-line py-6 lg:gap-x-8 ${canChoose ? 'lg:grid-cols-[1fr_9rem_10rem]' : ''}`}
            >
              <div className="min-w-0">
                <h3
                  className={`text-xl leading-tight font-bold tracking-[-0.01em] lg:text-2xl ${quiet ? 'text-mute' : ''}`}
                >
                  {section.name}
                </h3>
                <p className="mt-1 text-mute">
                  {colours && (
                    <span
                      aria-hidden
                      className="mr-2 inline-block size-3 rounded-[3px]"
                      style={{ background: colours[section.id] }}
                    />
                  )}
                  {[
                    (colours || section.ticketType !== section.name) && section.ticketType,
                    openBatch(section),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  {!closed && known && <PlacesLeft section={section} left={left} coming={coming} />}
                  {!closed && !known && (
                    <span className="figures block">
                      {plural(section.capacity, nounOf(section))} in all
                    </span>
                  )}
                </p>
              </div>
              <p
                className={`display figures self-start text-right text-[1.75rem] lg:self-center lg:text-4xl ${quiet ? 'text-faint' : ''}`}
              >
                {formatPrice(section.priceMinor, section.currency)}
              </p>
              {canChoose && !gone && (
                <div className="max-lg:col-span-2">
                  {section.kind === SECTION_KIND.RESERVED ? (
                    <Button
                      ref={answerPress}
                      size={BUTTON_SIZE.SMALL}
                      className="w-full"
                      onClick={() => onOpenSection(section.id)}
                    >
                      Pick seats<span className="sr-only"> in {section.name}</span>
                    </Button>
                  ) : (
                    <Stepper
                      name={section.name}
                      value={quantity}
                      max={quantity + Math.min(roomLeft, left ?? roomLeft)}
                      disabled={busy}
                      onChange={(next) => onQuantity(section.id, next)}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {feePaid && (
        <p className="mt-4 text-[0.9375rem] text-mute">
          Prices include a {BOOKING_FEE} booking fee and GST. Nothing is added later.
        </p>
      )}
      {canChoose && (
        <p className={`${feePaid ? 'mt-1' : 'mt-4'} text-[0.9375rem] text-faint`}>
          {mostInWords(event)}
        </p>
      )}
    </>
  );
};

const nounOf = ({ kind }: EventSection) => (kind === SECTION_KIND.RESERVED ? 'seat' : 'place');

const PlacesLeft = ({
  section,
  left,
  coming,
}: {
  section: EventSection;
  left: number | null;
  coming: boolean;
}) => {
  if (left === null) {
    return coming ? (
      <span className="blank block">
        <Strokes w="9ch" />
      </span>
    ) : null;
  }
  if (left === 0) {
    return <span className="block font-semibold text-ink">Sold out</span>;
  }
  if (left <= FEW) {
    return <span className="block font-bold text-alert">Only {left} left</span>;
  }
  return <span className="figures block">{plural(left, nounOf(section))} left</span>;
};
