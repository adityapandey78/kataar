import type { ReactNode } from 'react';
import { PAYOUT_STATUS } from '@kataar/shared';
import { CopyButton } from '@/common/components/copy-button';
import { Rows } from '@/common/components/panel';
import { PaperSlip } from '@/common/components/receipt';
import { formatMoney, plural } from '@/common/helpers/format';
import { formatPayoutDay } from '@/common/helpers/payout-day';
import type { Payout } from '@/modules/money/types/services';

export const PayoutRows = ({ payouts }: { payouts: Payout[] }) => (
  <Rows>
    {payouts.map((payout, i) => (
      <li key={payout.id}>
        <PayoutDetails payout={payout} isNewest={i === 0} />
      </li>
    ))}
  </Rows>
);

const PayoutDetails = ({ payout, isNewest }: { payout: Payout; isNewest: boolean }) => {
  const { amountMinor, currency, status, createdAt, events } = payout;
  const hasFailed = status === PAYOUT_STATUS.FAILED;
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-baseline justify-between gap-x-5 py-3.5">
        <span className="figures text-lg font-bold">{formatMoney(amountMinor, currency)}</span>
        <span className={hasFailed ? 'font-medium text-alert' : 'text-mute'}>
          {payoutStatusText(payout)}
        </span>
        <span className="w-full text-mute">
          {formatPayoutDay(createdAt)}, {plural(events.length, 'event')}
        </span>
      </summary>
      <div className="max-w-md pt-2 pb-8">
        <PaperSlip
          title={`Payout, ${formatPayoutDay(createdAt)}`}
          lines={events.map((event) => ({
            key: event.id,
            name: event.amountMinor < 0 ? `${event.name}, refunds after its payout` : event.name,
            amountMinor: event.amountMinor,
          }))}
          total={{ key: 'total', name: 'Payout', amountMinor }}
          currency={currency}
        >
          {explainStatus(payout, isNewest)}
        </PaperSlip>
      </div>
    </details>
  );
};

const paidOn = ({ paidAt, createdAt }: Payout) => formatPayoutDay(paidAt ?? createdAt);

const payoutStatusText = (payout: Payout): string => {
  switch (payout.status) {
    case PAYOUT_STATUS.PENDING:
      return 'Being prepared';
    case PAYOUT_STATUS.SENT:
      return 'On its way';
    case PAYOUT_STATUS.PAID:
      return `Paid on ${paidOn(payout)}`;
    case PAYOUT_STATUS.FAILED:
      return 'Did not go through';
  }
};

/** Only what we know. When a bank shows the money is not ours to promise. */
const explainStatus = (payout: Payout, isNewest: boolean): ReactNode => {
  switch (payout.status) {
    case PAYOUT_STATUS.PENDING:
      return 'It is being handed to Razorpay.';
    case PAYOUT_STATUS.SENT:
      return 'Razorpay has it and is paying your bank. We ask once a day whether it got there, so your bank may show it first.';
    case PAYOUT_STATUS.PAID:
      return (
        <>
          Reported as paid on {paidOn(payout)}.
          {payout.bankReference && <BankReference reference={payout.bankReference} />}
        </>
      );
    case PAYOUT_STATUS.FAILED:
      return `Razorpay did not accept it, so it never left. ${isNewest ? 'The money is back in your balance, and goes with the next payout.' : 'The money went back to your balance.'}`;
  }
};

const BankReference = ({ reference }: { reference: string }) => (
  <>
    {' '}
    If you cannot find it, give your bank this reference.
    <span className="mt-2 flex flex-wrap items-center gap-x-4">
      <span className="figures font-bold break-all">{reference}</span>
      <CopyButton value={reference} label="Copy bank reference" />
    </span>
  </>
);
