'use client';
import { ButtonLink } from '@/common/components/button';
import { Digits } from '@/common/components/digits';
import { Rupee, Ticket } from '@/common/components/icons';
import { Queue } from '@/common/components/queue';
import { ActionLink } from '@/common/components/text-button';
import { BUTTON_TONE } from '@/common/constants/looks';
import { formatCountdown, formatPrice, plural } from '@/common/helpers/format';
import { secondsUntil } from '@/common/hooks/use-server-time';
import type { MyHold } from '@/common/services/my-tickets';

const LAST_MINUTE = 60;
const STROKES = 60;

/** The only thing on the page that runs out, so it stands first and says what happened when it did. */
export const HeldSeats = ({
  hold: { id, store, event, tickets, totalMinor, bookingFeeMinor, currency, heldAt, expiresAt },
  now,
}: {
  hold: MyHold;
  now: number;
}) => {
  const left = secondsUntil(expiresAt, now);
  const allTime = secondsUntil(expiresAt, Date.parse(heldAt));
  const urgent = left <= LAST_MINUTE;
  if (left === 0) {
    return (
      <section aria-label={`Seats for ${event.name}`} className="border-l-4 border-ink py-1 pl-5">
        <h2 className="text-2xl font-bold">These seats were let go</h2>
        <p className="mt-1 text-mute">
          Time ran out for {event.name}. If a payment went through after that, you get all of it
          back.
        </p>
        <ActionLink href={`/${store.slug}/events/${event.id}`}>Choose again</ActionLink>
      </section>
    );
  }
  return (
    <section
      aria-label={`Seats held for ${event.name}`}
      className="grid items-end gap-x-12 gap-y-5 border-b border-line pb-9 lg:grid-cols-[auto_minmax(0,1fr)_auto]"
    >
      <p
        role="timer"
        className={`display text-[5.5rem] !leading-[0.8] lg:text-[7rem] ${urgent ? 'text-rani' : ''}`}
      >
        <Digits>{formatCountdown(left)}</Digits>
      </p>
      <div className="min-w-0">
        <h2 className="text-xl leading-tight font-bold">
          {urgent ? 'Last minute to pay' : 'Held for you'}
        </h2>
        <p className="mt-1 mb-4 text-mute">
          {event.name}, {store.name}
          <br />
          {plural(tickets, 'ticket')}, {formatPrice(totalMinor + bookingFeeMinor, currency)}
        </p>
        <Queue
          total={STROKES}
          left={Math.ceil((STROKES * left) / allTime)}
          className={urgent ? 'text-rani' : ''}
        />
      </div>
      <ButtonLink
        href={`/${store.slug}/checkout/${id}`}
        tone={BUTTON_TONE.PRIMARY}
        className="max-lg:w-full"
      >
        {totalMinor === 0 ? <Ticket /> : <Rupee />}
        {totalMinor === 0 ? 'Get tickets' : 'Finish paying'}
      </ButtonLink>
      <p aria-live="assertive" className="sr-only">
        {urgent && `One minute left to pay for ${event.name}`}
      </p>
    </section>
  );
};
