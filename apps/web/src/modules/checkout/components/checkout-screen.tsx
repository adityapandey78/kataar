import { type CSSProperties, useState } from 'react';
import { Button, ButtonLink } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { Digits } from '@/common/components/digits';
import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { placeOf, TicketObject } from '@/common/components/ticket';
import { formatCountdown, formatMoney, plural } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { TicketLine } from '@/common/types/event';
import { URGENT } from '@/modules/checkout/constants';
import type { CheckoutScreenProps } from '@/modules/checkout/types';

export function CheckoutScreen(props: CheckoutScreenProps) {
  const { event, lines, state } = props;
  const confirmed = state === 'confirmed';
  const hurry = (state === 'ready' || state === 'paying') && props.secondsLeft <= URGENT;
  return (
    <div className="ambient" style={{ '--glow': glow(confirmed, hurry, event.id), '--glow-x': '72%' } as CSSProperties}>
      <div className="mx-auto grid max-w-[84rem] gap-10 px-5 pt-24 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-24 lg:px-10 lg:pt-32">
        <Status {...props} />
        <div className={state === 'expired' || state === 'refunding' ? 'max-lg:hidden' : ''}>
          {/* The slot the ticket hangs from, and prints out of once it is paid for */}
          <div aria-hidden className="relative z-10 -mx-2 h-3.5 rounded-full bg-[#030204] shadow-[inset_0_2px_3px_#000,0_1px_0_rgb(255_255_255/.3),0_0_0_1px_rgb(255_255_255/.12)]" />
          <div className="-mt-1.5 [clip-path:inset(0_-5rem_-6rem)]">
            <TicketObject key={confirmed ? 'printed' : 'held'} event={{ ...event, venue: event.venue.name, timezone: event.venue.timezone }} stock={confirmed ? 'printed' : 'blank'} className={confirmed ? 'print' : ''}>
              <Lines lines={lines} />
            </TicketObject>
          </div>
        </div>
      </div>
    </div>
  );
}

function glow(confirmed: boolean, hurry: boolean, eventId: string): string {
  if (confirmed) return paletteFor(eventId).a;
  return hurry ? '#8a1240' : '#3a3340';
}

function Lines({ lines }: { lines: TicketLine[] }) {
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
}

function Status(props: CheckoutScreenProps) {
  const { storeSlug, event, state, lines } = props;
  switch (state) {
    case 'ready':
    case 'paying':
      return <Pay {...props} />;
    case 'confirmed':
      return (
        <Outcome title={lines.length === 1 ? 'You are in' : `All ${lines.length} are yours`} body={`${plural(lines.length, 'ticket')} for ${event.name}. The entry code is in My tickets, ready for the gate.`}>
          <div className="flex flex-wrap gap-3.5">
            <ButtonLink href={props.ticketHref} tone="rani" className="max-sm:w-full">
              Show ticket
            </ButtonLink>
            <ButtonLink href={props.exploreHref} className="max-sm:w-full">
              Back to Explore
            </ButtonLink>
          </div>
        </Outcome>
      );
    case 'expired':
      return (
        <Outcome title="Time ran out" body="Your tickets went back on sale. They may still be there if you are quick. If a payment went through after time ran out, you get all of it back.">
          <ButtonLink href={`/${storeSlug}/events/${event.id}`} tone="rani">
            Choose again
          </ButtonLink>
        </Outcome>
      );
    case 'refunding':
      return (
        <Outcome title="Refund on its way" body="The payment arrived after your time ran out, so we could not issue the tickets. The full amount is being refunded to the account you paid from. You do not need to do anything.">
          <ButtonLink href={`/${storeSlug}/events/${event.id}`}>Back to the event</ButtonLink>
        </Outcome>
      );
  }
}

function Pay({ lines, totalMinor, currency, secondsLeft, state, error, release, onPay, onRelease }: CheckoutScreenProps) {
  const [asking, setAsking] = useState(false);
  const urgent = secondsLeft <= URGENT;
  const paying = state === 'paying';
  const free = totalMinor === 0;
  return (
    <div className="contents lg:block">
      <section aria-label="Time left" className={urgent ? 'text-rani' : ''}>
        <h1 className="text-xl font-bold tracking-[-0.01em] text-ink lg:text-2xl">{urgent ? 'Last minute to pay' : 'Held for you'}</h1>
        <p role="timer" className="display mt-1 text-[clamp(8rem,38vw,17rem)] !leading-[0.86]">
          <span key={urgent ? secondsLeft : 'calm'} className={`inline-block origin-left ${urgent ? 'urgent' : ''}`}>
            <Digits>{formatCountdown(secondsLeft)}</Digits>
          </span>
        </p>
        <Queue total={60} left={secondsLeft > 0 ? ((secondsLeft - 1) % 60) + 1 : 0} className="mt-5 lg:h-7" />
        <p aria-live="assertive" className="sr-only">
          {warning(secondsLeft)}
        </p>
      </section>

      <div className="z-20 max-lg:sticky max-lg:bottom-4 max-lg:order-last max-lg:rounded-xl max-lg:bg-lifted max-lg:p-4 max-lg:shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:mt-14 lg:max-w-xl">
        {error && (
          <div className="mb-4">
            <Notice error>{error}</Notice>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-4 px-1 lg:border-t lg:border-line lg:px-0 lg:pt-6">
          <p className="text-lg font-bold">{plural(lines.length, 'ticket')}</p>
          <p className="display figures text-[2rem] lg:text-5xl">{free ? 'Free' : formatMoney(totalMinor, currency)}</p>
        </div>
        <Button tone="rani" busy={paying} onClick={onPay} className="mt-4 w-full lg:mt-7 lg:min-h-16 lg:text-xl">
          {payLabel(paying, free, formatMoney(totalMinor, currency))}
        </Button>
        {!paying && (
          <button type="button" onClick={() => setAsking(true)} className="mt-3 -mb-2 min-h-11 w-full font-semibold text-mute hover:text-ink">
            Let these tickets go
          </button>
        )}
        <ConfirmDialog
          open={asking && !paying}
          danger
          title="Let these tickets go?"
          body="They go back on sale at once, and someone else may take them."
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
}

function payLabel(paying: boolean, free: boolean, total: string): string {
  if (paying) return free ? 'Getting your tickets' : 'Waiting for your payment';
  return free ? 'Get tickets' : `Pay ${total}`;
}

/** Changes three times in a hold, so a screen reader is interrupted three times and not every second. */
function warning(secondsLeft: number): string {
  if (secondsLeft <= 10) return '10 seconds left';
  if (secondsLeft <= URGENT) return 'One minute left to pay';
  if (secondsLeft <= 180) return 'Three minutes left to pay';
  return '';
}

function Outcome({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <section aria-live="polite" className="rise lg:pt-10">
      <h1 className="display text-[clamp(4rem,10.5vw,9.75rem)]">{title}</h1>
      <p className="mt-6 mb-8 max-w-lg text-lg leading-snug text-mute lg:mt-9 lg:text-xl">{body}</p>
      {children}
    </section>
  );
}
