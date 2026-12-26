import { SECTION_KIND } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { Button } from '@/common/components/button';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { replayEarlyPress } from '@/common/helpers/early-press';
import { formatPrice, plural } from '@/common/helpers/format';
import type { EventSection } from '@/common/types/event';
import { Stepper } from '@/modules/event/components/stepper';
import type { SectionRowProps } from '@/modules/event/types/components';

const FEW = 20;

export const SectionRow = (props: SectionRowProps) => {
  const { section, canChoose, isClosed, left, quantity } = props;
  const isGone = left === 0 && quantity === 0;
  const isQuiet = isGone || isClosed;
  return (
    <li
      id={`section-${section.id}`}
      className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-4 border-b border-line py-6 lg:gap-x-8 ${canChoose ? 'lg:grid-cols-[1fr_9rem_10rem]' : ''}`}
    >
      <div className="min-w-0">
        <h3
          className={`text-xl leading-tight font-bold tracking-[-0.01em] lg:text-2xl ${isQuiet ? 'text-mute' : ''}`}
        >
          {section.name}
        </h3>
        <SectionDetails {...props} />
      </div>
      <p
        className={`display figures self-start text-right text-[1.75rem] lg:self-center lg:text-4xl ${isQuiet ? 'text-faint' : ''}`}
      >
        {formatPrice(section.priceMinor, section.currency)}
      </p>
      {canChoose && !isGone && (
        <div className="max-lg:col-span-2">
          <SectionChoice {...props} />
        </div>
      )}
    </li>
  );
};

const SectionDetails = ({
  section,
  colour,
  batchName,
  isClosed,
  isAvailabilityKnown,
  left,
  isLoading,
}: SectionRowProps) => {
  const ticketType =
    colour !== undefined || section.ticketType !== section.name ? section.ticketType : null;
  return (
    <p className="mt-1 text-mute">
      {colour !== undefined && (
        <span
          aria-hidden
          className="mr-2 inline-block size-3 rounded-[3px]"
          style={{ background: colour }}
        />
      )}
      {[ticketType, batchName].filter(Boolean).join(', ')}
      {!isClosed && isAvailabilityKnown && (
        <PlacesLeft section={section} left={left} isLoading={isLoading} />
      )}
      {!isClosed && !isAvailabilityKnown && (
        <span className="figures block">{plural(section.capacity, nounOf(section))} in all</span>
      )}
    </p>
  );
};

const SectionChoice = ({
  section,
  left,
  quantity,
  ticketsUntilLimit,
  busy,
  onOpenSection,
  onQuantity,
}: SectionRowProps) =>
  section.kind === SECTION_KIND.RESERVED ? (
    <Button
      ref={replayEarlyPress}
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
      max={quantity + Math.min(ticketsUntilLimit, left ?? ticketsUntilLimit)}
      disabled={busy}
      onChange={(next) => onQuantity(section.id, next)}
    />
  );

const PlacesLeft = ({
  section,
  left,
  isLoading,
}: Pick<SectionRowProps, 'section' | 'left' | 'isLoading'>) => {
  if (left === null) {
    return isLoading ? (
      <span className="blank block">
        <BlankText width="9ch" />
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

const nounOf = ({ kind }: EventSection) => (kind === SECTION_KIND.RESERVED ? 'seat' : 'place');
