'use client';
import Link from 'next/link';
import { canPayOut, MIN_PAYOUT_MINOR, PAYOUT_CURRENCY, PAYOUT_DELAY_DAYS } from '@kataar/shared';
import { Amount } from '@/common/components/amount';
import { Empty } from '@/common/components/empty';
import { Panel, Rows } from '@/common/components/panel';
import { EMPTY_REASON } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { formatMoney } from '@/common/helpers/format';
import { formatPayoutDay } from '@/common/helpers/payout-day';
import { payoutSummary } from '@/modules/money/helpers/payout-summary';
import type { Payouts } from '@/modules/money/types/services';

export const UnpaidMoney = ({ payouts }: { payouts: Payouts }) => {
  const { upcoming, now } = payouts;
  if (upcoming.length === 0 && payouts.payouts.length === 0) {
    return (
      <Empty reason={EMPTY_REASON.NOTHING_YET} title="Nothing to pay out yet">
        It adds up here from the first paid ticket.
      </Empty>
    );
  }
  const { amountMinor, text } = payoutSummary(payouts);
  return (
    <div className="grid gap-10">
      <Panel title="Not paid out yet">
        <Amount minor={amountMinor} currency={PAYOUT_CURRENCY} max={6} />
        <p className="mt-4 text-lg">{text}</p>
      </Panel>
      {upcoming.length > 0 && (
        <Panel title="Coming up">
          <Rows>
            {upcoming.map((eventMoney) => (
              <UpcomingRow key={eventMoney.event.id} eventMoney={eventMoney} now={now} />
            ))}
          </Rows>
          <p className="mt-4 text-[0.9375rem] leading-snug text-mute">
            Money for an event can leave {PAYOUT_DELAY_DAYS} days after it ends. Everything that is
            due goes in one transfer a day. Refunds given after that are taken from the next payout.
            Less than {formatMoney(MIN_PAYOUT_MINOR, PAYOUT_CURRENCY)} waits for the next event.
          </p>
        </Panel>
      )}
    </div>
  );
};

const UpcomingRow = ({
  eventMoney: { event, amountMinor, payableAt, stopped },
  now,
}: {
  eventMoney: Payouts['upcoming'][number];
  now: string;
}) => (
  <li>
    <Link
      href={`${ROUTE.EVENTS}/${event.id}`}
      className="row-link flex items-baseline justify-between gap-5 py-3.5"
    >
      <span className="min-w-0">
        <span className="block text-[1.0625rem] font-bold break-words">{event.name}</span>
        <span className="text-mute">
          {payableText(payableAt, canPayOut(stopped, amountMinor), now)}
        </span>
      </span>
      <span className="figures shrink-0 text-right font-bold">
        {formatMoney(amountMinor, PAYOUT_CURRENCY)}
        {payableAt > now && <span className="font-normal text-mute"> so far</span>}
      </span>
    </Link>
  </li>
);

const payableText = (payableAt: string, isPayable: boolean, now: string): string => {
  if (!isPayable) {
    return 'Waits until Kataar has settled something with this event';
  }
  return payableAt > now
    ? `Can leave from ${formatPayoutDay(payableAt)}`
    : `Due since ${formatPayoutDay(payableAt)}`;
};

export const MoneyElsewhere = ({ amounts }: { amounts: Payouts['elsewhere'] }) => (
  <Panel title="Not part of automatic payouts">
    <div className="border-t border-line pt-4">
      {amounts.map(({ currency, amountMinor }) => (
        <p key={currency} className="figures text-lg font-bold">
          {formatMoney(amountMinor, currency)}
        </p>
      ))}
      <p className="mt-2 text-mute">
        This is yours, but it was taken through Stripe or in another currency. Automatic payouts
        cover only rupees taken through Razorpay.
      </p>
    </div>
  </Panel>
);
