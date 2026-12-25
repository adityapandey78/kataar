import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Digits } from '@/common/components/digits';
import { Back, Ticket, Trash } from '@/common/components/icons';
import { Loader } from '@/common/components/loader';
import { Queue } from '@/common/components/queue';
import { placeOf, TicketObject } from '@/common/components/ticket';
import { BUTTON_TONE, TICKET_STOCK } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { formatCountdown, formatMoney, plural } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import { linesInWords } from '@/common/helpers/seat-words';
import { useAfter } from '@/common/hooks/use-after';
import { backToExplore } from '@/common/hooks/use-last-explore';
import type { TicketLine } from '@/common/types/event';
import { CheckoutFrame, DIM } from '@/modules/checkout/components/checkout-frame';
import { ProblemNotice } from '@/modules/checkout/components/problem-notice';
import { CHECKOUT_STATE } from '@/modules/checkout/constants/checkout';
import { LONG_CONFIRMATION_MS, URGENT } from '@/modules/checkout/constants/timing';
import { refundWords } from '@/modules/checkout/helpers/refund-words';
import { OFFLINE } from '@/modules/checkout/helpers/says';
import type { CheckoutScreenProps } from '@/modules/checkout/types/checkout';

export const CheckoutScreen = (props: CheckoutScreenProps) => {
  const { event, lines, state } = props;
  const confirmed = state === CHECKOUT_STATE.CONFIRMED;
  const hurry =
    (state === CHECKOUT_STATE.READY || state === CHECKOUT_STATE.PAYING) &&
    props.secondsLeft <= URGENT;
  return (
    <CheckoutFrame
      glow={glow(confirmed, hurry, event.id)}
      hideTicket={
        state === CHECKOUT_STATE.EXPIRED ||
        state === CHECKOUT_STATE.REFUNDING ||
        state === CHECKOUT_STATE.CANCELLED
      }
      ticket={
        <TicketObject
          key={confirmed ? 'printed' : 'held'}
          event={{ ...event, venue: event.venue.name, timezone: event.venue.timezone }}
          stock={confirmed ? TICKET_STOCK.PRINTED : TICKET_STOCK.UNPAID}
          className={confirmed ? 'print' : ''}
        >
          <Lines lines={lines} />
        </TicketObject>
      }
    >
      <Status {...props} />
    </CheckoutFrame>
  );
};

const glow = (confirmed: boolean, hurry: boolean, eventId: string): string => {
  if (confirmed) {
    return paletteFor(eventId).a;
  }
  return hurry ? '#8a1240' : DIM;
};

const Lines = ({ lines }: { lines: TicketLine[] }) => {
  return (
    <ul className="grid gap-3.5">
      {[...Map.groupBy(lines, (line) => line.section)].map(([section, group]) => (
        <li key={section} className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="leading-tight font-semibold opacity-85">{section}</p>
            {[...new Set(group.map(placeOf))].map((place) => (
              <p key={place} className="text-lg leading-tight font-bold">
                {place}
              </p>
            ))}
          </div>
          <p className="shrink-0 font-bold">{plural(group.length, 'ticket')}</p>
        </li>
      ))}
    </ul>
  );
};

const Status = (props: CheckoutScreenProps) => {
  const { storeSlug, event, state, lines } = props;
  switch (state) {
    case CHECKOUT_STATE.READY:
    case CHECKOUT_STATE.PAYING:
      return <Pay {...props} />;
    case CHECKOUT_STATE.CONFIRMING:
      return <Confirming eventId={event.id} />;
    case CHECKOUT_STATE.CONFIRMED:
      return (
        <Outcome
          title={lines.length === 1 ? 'You are in' : `All ${lines.length} are yours`}
          body={`${plural(lines.length, 'ticket')} for ${event.name}. The entry code is in My tickets, ready for the gate.`}
        >
          <div className="flex flex-wrap gap-3.5">
            <ButtonLink
              href={props.ticketHref}
              tone={BUTTON_TONE.PRIMARY}
              className="max-sm:w-full"
            >
              <Ticket />
              Show ticket
            </ButtonLink>
            <ButtonLink href={props.exploreHref} onClick={backToExplore} className="max-sm:w-full">
              <Back />
              Back to Explore
            </ButtonLink>
          </div>
        </Outcome>
      );
    case CHECKOUT_STATE.EXPIRED:
      return (
        <Outcome
          title="Time ran out"
          body="Your tickets went back on sale. They may still be there if you are quick. If a payment went through after time ran out, you get all of it back."
        >
          <ButtonLink href={`/${storeSlug}/events/${event.id}`} tone={BUTTON_TONE.PRIMARY}>
            Choose again
          </ButtonLink>
        </Outcome>
      );
    case CHECKOUT_STATE.REFUNDING:
      return (
        <Outcome {...refundWords(props.refund, props.storeName, event.cancelled)}>
          <ButtonLink href={ROUTE.MY_TICKETS}>My tickets</ButtonLink>
        </Outcome>
      );
    case CHECKOUT_STATE.CANCELLED:
      return (
        <Outcome
          {...(event.cancelled
            ? {
                title: 'This event is cancelled',
                body: 'The organizer called it off, so there are no tickets any more. Whatever you have paid goes back to you, and My tickets says where it is.',
              }
            : {
                title: 'This order was refunded',
                body: 'Its tickets no longer work. The refund is under My tickets.',
              })}
        >
          <ButtonLink href={ROUTE.MY_TICKETS}>My tickets</ButtonLink>
        </Outcome>
      );
  }
};

/** They have paid as far as Razorpay is concerned. Nothing here may look like a way to pay again. */
const Confirming = ({ eventId }: { eventId: string }) => {
  const long = useAfter(LONG_CONFIRMATION_MS);
  return (
    // The loader stands where the clock was, and on a large screen level with the middle of the ticket
    <Outcome
      waiting={<Loader of={eventId} />}
      title="Confirming your payment"
      body={
        long
          ? 'Still waiting for Razorpay. You can close this page. If the payment came in time, your tickets are in My tickets and in your email. If it came too late, you get all of it back.'
          : 'Razorpay says you have paid, and we are waiting for its confirmation. Do not pay again. This page changes by itself.'
      }
    />
  );
};

const Pay = ({
  storeSlug,
  inTurns,
  lines,
  totalMinor,
  bookingFeeMinor,
  currency,
  secondsLeft,
  state,
  started,
  problem,
  unreachable,
  release,
  onPay,
  onRelease,
}: CheckoutScreenProps) => {
  const [asking, setAsking] = useState(false);
  const urgent = secondsLeft <= URGENT;
  const paying = state === CHECKOUT_STATE.PAYING;
  const free = totalMinor === 0;
  const said = problem ?? (unreachable ? OFFLINE : null);
  return (
    // Nothing may lie over the payment window
    <div data-quiet={(paying && !free) || undefined} className="contents lg:block">
      <section aria-label="Time left" className={urgent ? 'text-rani' : ''}>
        <h1 className="text-xl font-bold tracking-[-0.01em] text-ink lg:text-2xl">
          {urgent ? 'Last minute to pay' : 'Held for you'}
        </h1>
        <p role="timer" className="display mt-1 text-[clamp(8rem,38vw,17rem)] !leading-[0.86]">
          <span
            key={urgent ? secondsLeft : 'calm'}
            className={`inline-block origin-left ${urgent ? 'urgent' : ''}`}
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
          {warning(secondsLeft)}
        </p>
      </section>

      <div className="z-20 max-lg:sticky max-lg:bottom-4 max-lg:order-last max-lg:rounded-xl max-lg:bg-lifted max-lg:p-4 max-lg:shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:mt-14 lg:max-w-xl">
        {said && (
          <div className="mb-4">
            <ProblemNotice storeSlug={storeSlug} problem={said} />
          </div>
        )}
        <div className="flex items-baseline justify-between gap-4 px-1 lg:border-t lg:border-line lg:px-0 lg:pt-6">
          <div className="min-w-0">
            <p className="text-lg font-bold">{plural(lines.length, 'ticket')}</p>
            {/* This card lies over the ticket on a phone, just where the seats are */}
            <p className="leading-snug text-mute lg:hidden">{linesInWords(lines)}</p>
          </div>
          <p className="display figures shrink-0 text-[2rem] lg:text-5xl">
            {free ? 'Free' : formatMoney(totalMinor, currency)}
          </p>
        </div>
        {bookingFeeMinor > 0 && (
          <p className="figures mt-1 px-1 leading-snug text-mute lg:mt-2 lg:px-0">
            {formatMoney(totalMinor - bookingFeeMinor, currency)} and a booking fee of{' '}
            {formatMoney(bookingFeeMinor, currency)}, GST included
          </p>
        )}
        <Button
          tone={BUTTON_TONE.PRIMARY}
          busy={paying}
          onClick={onPay}
          className="mt-4 w-full lg:mt-7 lg:min-h-16 lg:text-xl"
        >
          {payLabel(paying, free, formatMoney(totalMinor, currency))}
        </Button>
        {!paying && !started && (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="mt-3 -mb-2 flex min-h-11 w-full items-center justify-center gap-2 font-semibold text-mute hover:text-ink"
          >
            <Trash />
            Let these tickets go
          </button>
        )}
        {!paying && started && (
          <p className="mt-4 px-1 leading-snug text-mute lg:px-0">
            You have started to pay, so these tickets stay held until the time runs out. If you do
            not finish, they go back on sale by themselves.
          </p>
        )}
        <ConfirmDialog
          open={asking && !paying}
          danger
          title="Let these tickets go?"
          body={`They go back on sale at once, and someone else may take them.${inTurns ? ' If your turn is over by then, you start at the end of the line again.' : ''}`}
          confirmLabel="Let them go"
          cancelLabel="Keep them"
          busy={release.busy}
          error={release.error}
          onConfirm={onRelease}
          onCancel={() => setAsking(false)}
        />
      </div>
    </div>
  );
};

const payLabel = (paying: boolean, free: boolean, total: string): string => {
  if (paying) {
    return free ? 'Getting your tickets' : 'Waiting for your payment';
  }
  return free ? 'Get tickets' : `Pay ${total}`;
};

/** Changes three times in a hold, so a screen reader is interrupted three times and not every second. */
const warning = (secondsLeft: number): string => {
  if (secondsLeft <= 10) {
    return '10 seconds left';
  }
  if (secondsLeft <= URGENT) {
    return 'One minute left to pay';
  }
  if (secondsLeft <= 180) {
    return 'Three minutes left to pay';
  }
  return '';
};

/** Takes the place of everything that stood here, and with it the button that was just pressed and the part of the page they looked at. */
const Outcome = ({
  title,
  body,
  waiting,
  children,
}: {
  title: string;
  body: string;
  /** What moves above the title while it is not over yet. */ waiting?: React.ReactNode;
  children?: React.ReactNode;
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return (
    <section
      aria-live="polite"
      className={waiting ? 'rise pt-3 text-center lg:pt-34' : 'rise lg:pt-10'}
    >
      {waiting && <div className="mb-8 grid justify-items-center lg:mb-10">{waiting}</div>}
      <h1
        ref={heading}
        tabIndex={-1}
        className="display text-[clamp(4rem,10.5vw,9.75rem)] outline-none"
      >
        {title}
      </h1>
      <p className="mx-auto mt-6 mb-8 max-w-lg text-lg leading-snug text-mute lg:mt-9 lg:text-xl">
        {body}
      </p>
      {children}
    </section>
  );
};
