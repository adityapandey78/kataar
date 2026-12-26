import { useState } from 'react';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Digits } from '@/common/components/digits';
import { Trash } from '@/common/components/icons';
import { Queue } from '@/common/components/queue';
import { BUTTON_TONE } from '@/common/constants/looks';
import { LAST_MINUTE_SECONDS } from '@/common/constants/time';
import { formatCountdown, formatMoney, plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-text';
import { ProblemNotice } from '@/modules/checkout/components/problem-notice';
import { CHECKOUT_STATE } from '@/modules/checkout/constants/checkout';
import { CONNECTION_LOST } from '@/modules/checkout/helpers/checkout-messages';
import type { CheckoutScreenProps } from '@/modules/checkout/types/components';

export const PaymentPanel = (props: CheckoutScreenProps) => {
  const { storeSlug, totalMinor, currency, secondsLeft, state, isUnreachable, onPay } = props;
  const isPaying = state === CHECKOUT_STATE.PAYING;
  const isFree = totalMinor === 0;
  const problem = props.problem ?? (isUnreachable ? CONNECTION_LOST : null);
  return (
    // Nothing may lie over the payment window
    <div data-quiet={(isPaying && !isFree) || undefined} className="contents lg:block">
      <TimeLeft secondsLeft={secondsLeft} />
      <div className="z-20 max-lg:sticky max-lg:bottom-4 max-lg:order-last max-lg:rounded-xl max-lg:bg-lifted max-lg:p-4 max-lg:shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:mt-14 lg:max-w-xl">
        {problem && (
          <div className="mb-4">
            <ProblemNotice storeSlug={storeSlug} problem={problem} />
          </div>
        )}
        <Price {...props} />
        <Button
          tone={BUTTON_TONE.PRIMARY}
          busy={isPaying}
          onClick={onPay}
          className="mt-4 w-full lg:mt-7 lg:min-h-16 lg:text-xl"
        >
          {payLabel(isPaying, isFree, formatMoney(totalMinor, currency))}
        </Button>
        <ReleaseTickets {...props} isPaying={isPaying} />
      </div>
    </div>
  );
};

const TimeLeft = ({ secondsLeft }: { secondsLeft: number }) => {
  const isLastMinute = secondsLeft <= LAST_MINUTE_SECONDS;
  return (
    <section aria-label="Time left" className={isLastMinute ? 'text-rani' : ''}>
      <h1 className="text-xl font-bold tracking-[-0.01em] text-ink lg:text-2xl">
        {isLastMinute ? 'Last minute to pay' : 'Held for you'}
      </h1>
      <p role="timer" className="display mt-1 text-[clamp(8rem,38vw,17rem)] !leading-[0.86]">
        <span
          key={isLastMinute ? secondsLeft : 'calm'}
          className={`inline-block origin-left ${isLastMinute ? 'urgent' : ''}`}
        >
          <Digits>{formatCountdown(secondsLeft)}</Digits>
        </span>
      </p>
      <Queue
        total={60}
        left={secondsLeft > 0 ? ((secondsLeft - 1) % 60) + 1 : 0}
        className="mt-5 lg:h-7"
      />
      <p aria-live="assertive" className="sr-only">
        {timeWarning(secondsLeft)}
      </p>
    </section>
  );
};

/** Changes three times in a hold, so a screen reader is interrupted three times and not every second. */
const timeWarning = (secondsLeft: number): string => {
  if (secondsLeft <= 10) {
    return '10 seconds left';
  }
  if (secondsLeft <= LAST_MINUTE_SECONDS) {
    return 'One minute left to pay';
  }
  if (secondsLeft <= 180) {
    return 'Three minutes left to pay';
  }
  return '';
};

const Price = ({
  tickets,
  totalMinor,
  bookingFeeMinor,
  currency,
}: Pick<CheckoutScreenProps, 'tickets' | 'totalMinor' | 'bookingFeeMinor' | 'currency'>) => (
  <>
    <div className="flex items-baseline justify-between gap-4 px-1 lg:border-t lg:border-line lg:px-0 lg:pt-6">
      <div className="min-w-0">
        <p className="text-lg font-bold">{plural(tickets.length, 'ticket')}</p>
        {/* This card lies over the ticket on a phone, just where the seats are */}
        <p className="leading-snug text-mute lg:hidden">{linesInWords(tickets)}</p>
      </div>
      <p className="display figures shrink-0 text-[2rem] lg:text-5xl">
        {totalMinor === 0 ? 'Free' : formatMoney(totalMinor, currency)}
      </p>
    </div>
    {bookingFeeMinor > 0 && (
      <p className="figures mt-1 px-1 leading-snug text-mute lg:mt-2 lg:px-0">
        {formatMoney(totalMinor - bookingFeeMinor, currency)} and a booking fee of{' '}
        {formatMoney(bookingFeeMinor, currency)}, GST included
      </p>
    )}
  </>
);

const payLabel = (isPaying: boolean, isFree: boolean, total: string): string => {
  if (isPaying) {
    return isFree ? 'Getting your tickets' : 'Waiting for your payment';
  }
  return isFree ? 'Get tickets' : `Pay ${total}`;
};

const ReleaseTickets = ({
  hasWaitingRoom,
  hasStartedPayment,
  isPaying,
  release,
  onRelease,
}: Pick<CheckoutScreenProps, 'hasWaitingRoom' | 'hasStartedPayment' | 'release' | 'onRelease'> & {
  isPaying: boolean;
}) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const queueWarning = hasWaitingRoom
    ? ' If your turn is over by then, you start at the end of the queue again.'
    : '';
  return (
    <>
      {!isPaying && !hasStartedPayment && (
        <button
          type="button"
          onClick={() => setIsConfirming(true)}
          className="mt-3 -mb-2 flex min-h-11 w-full items-center justify-center gap-2 font-semibold text-mute hover:text-ink"
        >
          <Trash />
          Let these tickets go
        </button>
      )}
      {!isPaying && hasStartedPayment && (
        <p className="mt-4 px-1 leading-snug text-mute lg:px-0">
          You have started to pay, so these tickets stay held until the time runs out. If you do not
          finish, they go back on sale by themselves.
        </p>
      )}
      <ConfirmDialog
        open={isConfirming && !isPaying}
        danger
        title="Let these tickets go?"
        body={`They go back on sale at once, and someone else may take them.${queueWarning}`}
        confirmLabel="Let them go"
        cancelLabel="Keep them"
        busy={release.busy}
        error={release.error}
        onConfirm={onRelease}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  );
};
