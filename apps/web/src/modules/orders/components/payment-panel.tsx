'use client';
import type { ReactNode } from 'react';
import { ORDER_STATUS } from '@kataar/shared';
import { Help } from '@/common/components/controls';
import { CopyButton } from '@/common/components/copy-button';
import { Panel } from '@/common/components/panel';
import { MONEY_EXPLANATIONS } from '@/common/components/receipt';
import { formatMoney } from '@/common/helpers/format';
import { PAID_BY_NAMES, PROVIDERS } from '@/common/helpers/order-text';
import type { OrderDetails } from '@/common/types/services';

const ABOUT_BOOKING_FEE =
  'What the buyer pays Kataar on top of your price, GST included. It is no part of your sales, and a refund gives it back to them.';

export const PaymentPanel = ({ order }: { order: OrderDetails }) => {
  const { payment } = order;
  return (
    <Panel title="Payment">
      {payment ? (
        <PaymentFacts order={order} payment={payment} />
      ) : (
        <p className="border-t border-line pt-4">{outsidePaymentText(order)}</p>
      )}
    </Panel>
  );
};

const outsidePaymentText = ({ totalMinor, boxOffice }: OrderDetails): string => {
  if (totalMinor === 0) {
    return boxOffice ? 'Given away at the box office' : 'Free tickets, no payment';
  }
  return boxOffice?.paidBy
    ? `Paid at the box office: ${PAID_BY_NAMES[boxOffice.paidBy]}`
    : "Sold outside Kataar's payments";
};

const PaymentFacts = ({
  order: { totalMinor, bookingFeeMinor, currency, status, lines },
  payment: { provider, providerPaymentId, feeMinor, gstMinor, yoursMinor },
}: {
  order: OrderDetails;
  payment: NonNullable<OrderDetails['payment']>;
}) => (
  <dl className="divide-y divide-line border-y border-line">
    <Fact term="Paid with">
      {PROVIDERS[provider]}
      {providerPaymentId && (
        <span className="flex flex-wrap items-center justify-end gap-x-4 font-normal text-mute">
          <span className="break-all">{providerPaymentId}</span>
          <CopyButton
            value={providerPaymentId}
            label={`Copy payment number: ${providerPaymentId}`}
          />
        </span>
      )}
    </Fact>
    <Fact term="Buyer paid">{formatMoney(totalMinor + bookingFeeMinor, currency)}</Fact>
    {bookingFeeMinor > 0 && (
      <>
        <Fact term="Booking fee" help={<Help about="the booking fee">{ABOUT_BOOKING_FEE}</Help>}>
          {formatMoney(bookingFeeMinor, currency)}
        </Fact>
        <Fact term="Your tickets">{formatMoney(totalMinor, currency)}</Fact>
      </>
    )}
    {/* With nothing sold there was no fee, and nothing to keep */}
    {lines.length > 0 && (
      <>
        <Fact term="Kataar's fee" help={<Help about="Kataar's fee">{MONEY_EXPLANATIONS.fee}</Help>}>
          {formatMoney(feeMinor, currency)}
        </Fact>
        <Fact
          term="GST on the fee"
          help={<Help about="GST on the fee">{MONEY_EXPLANATIONS.gst}</Help>}
        >
          {formatMoney(gstMinor, currency)}
        </Fact>
        <Fact term={status === ORDER_STATUS.SOLD ? 'Yours' : 'Yours, until the refund'}>
          <span className="text-xl">{formatMoney(yoursMinor, currency)}</span>
        </Fact>
      </>
    )}
  </dl>
);

const Fact = ({
  term,
  help,
  children,
}: {
  term: string;
  help?: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex items-baseline justify-between gap-6 py-3">
    <dt className="shrink-0">
      {term}
      {help}
    </dt>
    <dd className="figures grid justify-items-end text-right font-bold">{children}</dd>
  </div>
);
