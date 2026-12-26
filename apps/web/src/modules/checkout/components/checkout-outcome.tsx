import { type ReactNode, useEffect, useRef } from 'react';
import { BehindTheDemo } from '@/common/components/behind-the-demo';
import { ButtonLink } from '@/common/components/button';
import { Back, Ticket } from '@/common/components/icons';
import { Loader } from '@/common/components/loader';
import { IS_DEMO } from '@/common/constants/demo';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { plural } from '@/common/helpers/format';
import { useHasElapsed } from '@/common/hooks/use-has-elapsed';
import { returnToExplore } from '@/common/hooks/use-last-explore';
import { CHECKOUT_STATE } from '@/modules/checkout/constants/checkout';
import { LONG_CONFIRMATION_MS } from '@/modules/checkout/constants/timing';
import { cancelledText, refundText } from '@/modules/checkout/helpers/refund-text';
import type { CheckoutScreenProps } from '@/modules/checkout/types/components';

export const CheckoutOutcome = ({
  storeSlug,
  storeName,
  event,
  state,
  tickets,
  refundStatus,
  ticketHref,
  exploreHref,
}: CheckoutScreenProps) => {
  switch (state) {
    case CHECKOUT_STATE.READY:
    case CHECKOUT_STATE.PAYING:
      return null;
    case CHECKOUT_STATE.CONFIRMING:
      return <Confirming eventId={event.id} />;
    case CHECKOUT_STATE.CONFIRMED:
      return (
        <Outcome
          title={tickets.length === 1 ? 'You are in' : `All ${tickets.length} are yours`}
          body={`${plural(tickets.length, 'ticket')} for ${event.name}. The entry code is in My tickets, ready for the gate.`}
        >
          <ConfirmedLinks ticketHref={ticketHref} exploreHref={exploreHref} />
          {IS_DEMO && <BehindTheDemo />}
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
        <Outcome {...refundText(refundStatus, storeName, event.cancelled)}>
          <ButtonLink href={ROUTE.MY_TICKETS}>My tickets</ButtonLink>
        </Outcome>
      );
    case CHECKOUT_STATE.CANCELLED:
      return (
        <Outcome {...cancelledText(event.cancelled)}>
          <ButtonLink href={ROUTE.MY_TICKETS}>My tickets</ButtonLink>
        </Outcome>
      );
  }
};

const ConfirmedLinks = ({
  ticketHref,
  exploreHref,
}: Pick<CheckoutScreenProps, 'ticketHref' | 'exploreHref'>) => (
  <div className="flex flex-wrap gap-3.5">
    <ButtonLink href={ticketHref} tone={BUTTON_TONE.PRIMARY} className="max-sm:w-full">
      <Ticket />
      Show ticket
    </ButtonLink>
    <ButtonLink href={exploreHref} onClick={returnToExplore} className="max-sm:w-full">
      <Back />
      Back to Explore
    </ButtonLink>
  </div>
);

/** They have paid as far as Razorpay is concerned. Nothing here may look like a way to pay again. */
const Confirming = ({ eventId }: { eventId: string }) => {
  const takesLong = useHasElapsed(LONG_CONFIRMATION_MS);
  return (
    <Outcome
      loader={<Loader eventId={eventId} />}
      title="Confirming your payment"
      body={
        takesLong
          ? 'Still waiting for Razorpay. You can close this page. If the payment came in time, your tickets are in My tickets and in your email. If it came too late, you get all of it back.'
          : 'Razorpay says you have paid, and we are waiting for its confirmation. Do not pay again. This page changes by itself.'
      }
    />
  );
};

/** Takes the place of everything that stood here, and with it the button that was just pressed and the part of the page they looked at. */
const Outcome = ({
  title,
  body,
  loader,
  children,
}: {
  title: string;
  body: string;
  loader?: ReactNode;
  children?: ReactNode;
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return (
    <section
      aria-live="polite"
      className={loader ? 'rise pt-3 text-center lg:pt-34' : 'rise lg:pt-10'}
    >
      {loader && <div className="mb-8 grid justify-items-center lg:mb-10">{loader}</div>}
      <h1
        ref={headingRef}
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
