import type { ReactNode } from 'react';
import { PAYOUT_STATUS } from '@kataar/shared';
import { CopyButton } from '@/common/components/copy-button';
import { PaperSlip } from '@/common/components/receipt';
import { formatMoney, plural } from '@/common/helpers/format';
import { payoutDay } from '@/common/helpers/payout-day';
import type { OnePayout } from '@/modules/money/services/payouts-api';

/** Every payout made, newest first. One opens to show which events it was for. */
export const PayoutRows = ({ payouts }: { payouts: OnePayout[] }) => {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {payouts.map((payout, i) => (
        <li key={payout.id}>
          <details>
            <summary className="flex min-h-11 cursor-pointer flex-wrap items-baseline justify-between gap-x-5 py-3.5">
              <span className="figures text-lg font-bold">
                {formatMoney(payout.amountMinor, payout.currency)}
              </span>
              <span
                className={
                  payout.status === PAYOUT_STATUS.FAILED ? 'font-medium text-alert' : 'text-mute'
                }
              >
                {state(payout)}
              </span>
              <span className="w-full text-mute">
                {payoutDay(payout.createdAt)}, {plural(payout.events.length, 'event')}
              </span>
            </summary>
            <div className="max-w-md pt-2 pb-8">
              <PaperSlip
                title={`Payout, ${payoutDay(payout.createdAt)}`}
                lines={payout.events.map(({ id, name, amountMinor }) => ({
                  key: id,
                  name: amountMinor < 0 ? `${name}, refunds after its payout` : name,
                  minor: amountMinor,
                }))}
                total={{ key: 'total', name: 'Payout', minor: payout.amountMinor }}
                currency={payout.currency}
              >
                {explained(payout, i === 0)}
              </PaperSlip>
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
};

const paidOn = ({ paidAt, createdAt }: OnePayout) => payoutDay(paidAt ?? createdAt);

const state = (payout: OnePayout): string => {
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
const explained = (payout: OnePayout, newest: boolean): ReactNode => {
  switch (payout.status) {
    case PAYOUT_STATUS.PENDING:
      return 'It is being handed to Razorpay.';
    case PAYOUT_STATUS.SENT:
      return 'Razorpay has it and is paying your bank. We ask once a day whether it got there, so your bank may show it first.';
    case PAYOUT_STATUS.PAID:
      return (
        <>
          Reported as paid on {paidOn(payout)}.
          {payout.bankReference && (
            <>
              {' '}
              If you cannot find it, give your bank this reference.
              <span className="mt-2 flex flex-wrap items-center gap-x-4">
                <span className="figures font-bold break-all">{payout.bankReference}</span>
                <CopyButton value={payout.bankReference} label="Copy bank reference" />
              </span>
            </>
          )}
        </>
      );
    case PAYOUT_STATUS.FAILED:
      return `Razorpay did not accept it, so it never left. ${newest ? 'The money is back in your balance, and goes with the next payout.' : 'The money went back to your balance.'}`;
  }
};
