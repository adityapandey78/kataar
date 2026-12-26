import { Button } from '@/common/components/button';
import { Queue } from '@/common/components/queue';
import { CURRENCY } from '@/common/constants/currency';
import { BUTTON_TONE } from '@/common/constants/looks';
import { formatCountdown, formatPrice, plural } from '@/common/helpers/format';
import { HOLD_SECONDS, HOUSE, MAX_SEATS } from '@/modules/landing/constants/example-house';
import {
  EXAMPLE_SALE_NEWS,
  EXAMPLE_SALE_STAGE,
  type ExampleSaleNews,
} from '@/modules/landing/constants/sale';
import { nameSeat } from '@/modules/landing/helpers/seat-name';
import type {
  PricedSeat,
  SaleCounterProps,
  SeatsLeftProps,
} from '@/modules/landing/types/components';

const LAST_SECONDS = 5;

export const SaleCounter = ({
  sale,
  yourSeats,
  freeCount,
  onHold,
  onPay,
  onRelease,
  onStartAgain,
}: SaleCounterProps) => {
  if (sale.stage === EXAMPLE_SALE_STAGE.PAID) {
    return <PaidSeats seats={yourSeats} />;
  }
  if (freeCount === 0 && yourSeats.length === 0) {
    return <SoldOut onStartAgain={onStartAgain} />;
  }
  const isHeld = sale.stage === EXAMPLE_SALE_STAGE.HELD;
  return (
    <>
      {isHeld ? (
        <HeldSeats seatCount={yourSeats.length} secondsLeft={sale.secondsLeft} />
      ) : (
        <SeatsLeft freeCount={freeCount} news={sale.news} pickedCount={yourSeats.length} />
      )}
      {/* One button for both, so that it keeps the keyboard when the seats are held */}
      <Button
        tone={BUTTON_TONE.PRIMARY}
        className={`w-full ${isHeld ? 'mt-5' : 'mt-3'}`}
        disabled={yourSeats.length === 0}
        onClick={isHeld ? onPay : onHold}
      >
        {isHeld ? `Pay ${formatTotal(yourSeats)}, pretend money` : holdButtonText(yourSeats)}
      </Button>
      {isHeld && (
        <button
          type="button"
          className="mt-2 min-h-11 font-semibold text-mute hover:text-ink"
          onClick={onRelease}
        >
          Let {yourSeats.length === 1 ? 'it' : 'them'} go
        </button>
      )}
    </>
  );
};

const holdButtonText = (seats: PricedSeat[]): string =>
  seats.length === 0
    ? 'Pick a seat first'
    : `Hold ${plural(seats.length, 'seat')}, ${formatTotal(seats)}`;

const formatTotal = (seats: PricedSeat[]): string =>
  formatPrice(
    seats.reduce((sum, { priceMinor }) => sum + priceMinor, 0),
    CURRENCY,
  );

const HeldSeats = ({ seatCount, secondsLeft }: { seatCount: number; secondsLeft: number }) => (
  <>
    <p className="text-lg font-bold">Held for you</p>
    <p
      role="timer"
      className={`display figures mt-1 text-[6.5rem] lg:text-[8.5rem] ${secondsLeft <= LAST_SECONDS ? 'text-alert' : ''}`}
    >
      {formatCountdown(secondsLeft)}
    </p>
    <Queue total={HOLD_SECONDS} left={secondsLeft} className="mt-3" />
    <p className="mt-4 leading-snug text-mute">
      Nobody else can take {seatCount === 1 ? 'this seat' : 'these seats'} now. Real sales give
      minutes, not {HOLD_SECONDS} seconds.
    </p>
  </>
);

const SeatsLeft = ({ freeCount, news, pickedCount }: SeatsLeftProps) => (
  <>
    <p className="display figures text-[6.5rem] lg:text-[8.5rem]" aria-hidden>
      {freeCount}
    </p>
    <p className="mt-1 text-lg font-bold">
      {/* Without the number, which stands above */}
      {plural(freeCount, 'seat').replace(/^\S+ /, '')} left, and going
    </p>
    <Queue total={HOUSE.seatCount} left={freeCount} className="mt-4" />
    <output
      className={`mt-4 block min-h-[2.75em] leading-snug ${news ? 'text-alert' : 'text-mute'}`}
    >
      {describeNews(news, pickedCount)}
    </output>
  </>
);

const PaidSeats = ({ seats }: { seats: PricedSeat[] }) => (
  <>
    <p className="display text-[3.5rem] lg:text-[4.5rem]">
      {seats.length === 1 ? `${nameSeat(seats[0]!)} is yours` : `${seats.length} seats are yours`}
    </p>
    <output className="mt-4 block text-lg text-mute">Paid, and out of everyone's reach.</output>
    <a href="#ticket" className="btn mt-6 w-full" data-tone="rani">
      See your ticket
    </a>
  </>
);

const SoldOut = ({ onStartAgain }: { onStartAgain(): void }) => (
  <>
    <p className="display text-[4.5rem] lg:text-[6rem]">Sold out</p>
    <output className="mt-4 block text-lg text-mute">Everyone else was quicker.</output>
    <Button className="mt-6 w-full" onClick={onStartAgain}>
      Open the sale again
    </Button>
  </>
);

const describeNews = (news: ExampleSaleNews | null, pickedCount: number): string => {
  switch (news) {
    case EXAMPLE_SALE_NEWS.TIME_RAN_OUT:
      return 'Time ran out, so your seats went back. The next buyer is already on them.';
    case EXAMPLE_SALE_NEWS.SOMEBODY_WAS_FASTER:
      return 'Someone just took a seat you picked. Hold them sooner.';
    case null:
      return describePicked(pickedCount);
  }
};

const describePicked = (pickedCount: number): string => {
  if (pickedCount === MAX_SEATS) {
    return `${MAX_SEATS} seats is the most for one buyer here.`;
  }
  return pickedCount > 0
    ? 'Picked is not held. Someone else can still take it.'
    : 'The other buyers are made up. The rules are the real ones.';
};
