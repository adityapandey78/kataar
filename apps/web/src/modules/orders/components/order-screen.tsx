'use client';
import type { ReactNode } from 'react';
import { ORDER_STATUS } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { CancelOrder } from '@/common/components/cancel-order';
import { Help } from '@/common/components/controls';
import { CopyButton } from '@/common/components/copy-button';
import { Return } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { PrintTickets } from '@/common/components/print-tickets';
import { ABOUT_MONEY } from '@/common/components/receipt';
import { Strokes } from '@/common/components/strokes';
import { BackLink, ConfirmButton } from '@/common/components/text-button';
import { BlankTicket, placeOf, sectionOf, TicketObject } from '@/common/components/ticket';
import { NOTICE_TONE, TICKET_STOCK } from '@/common/constants/looks';
import { formatMoney, formatPrice, plural } from '@/common/helpers/format';
import {
  orderStatus,
  PAID_BY_NAMES,
  PROVIDERS,
  REFUND_REASON_NAMES,
  REFUND_STATUS_NAMES,
} from '@/common/helpers/order-words';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import type { OrderDetails } from '@/common/services/sales';
import { owedIn, refundRefused, refundSays, retrySays } from '@/modules/orders/helpers/says';

const COLUMNS = 'grid grid-cols-1 items-start gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_25rem]';
const NAME = 'display text-[clamp(2.75rem,12.5vw,4.25rem)] break-words lg:text-[6rem]';
const TOTAL = 'display text-[clamp(4rem,20vw,6rem)] lg:text-[8.5rem]';

export const AllOrders = () => (
  <BackLink href="/dashboard/orders" className="-mt-4 mb-4">
    All orders
  </BackLink>
);

/** The place of an order that is on its way: who bought, for how much, and the ticket. */
export const BlankOrder = () => (
  <div className={COLUMNS}>
    <div>
      <p className={NAME}>
        <Strokes w="4.5em" />
      </p>
      <p className="mt-4 flex min-h-11 items-center text-lg">
        <Strokes w="22ch" />
      </p>
      <p>
        <Strokes w="30ch" />
      </p>
      <p className={`mt-8 lg:mt-12 ${TOTAL}`}>
        <Strokes w="2.4em" />
      </p>
      <div className="mt-20 max-lg:hidden">
        <RowsBlank rows={3} />
      </div>
    </div>
    <BlankTicket>
      <p className="leading-tight">
        <Strokes w="8ch" />
      </p>
      <p className="display mt-1 text-[1.625rem]">
        <Strokes w="5em" />
      </p>
    </BlankTicket>
  </div>
);

interface Props {
  order: OrderDetails;
  mayRefund: boolean;
  mayRetry: boolean;
  /** Of an order that was not paid through Kataar. */
  mayCancel: boolean;
  /** Shown when the order could not be read again. */
  outdated: ReactNode;
  onRefund(): Promise<unknown>;
  /** Sends what was refused once more. */
  onRetry(): Promise<unknown>;
  onCancelled(): unknown;
}

export const OrderScreen = ({
  order,
  mayRefund,
  mayRetry,
  mayCancel,
  outdated,
  onRefund,
  onRetry,
  onCancelled,
}: Props) => {
  const { account } = useAccount();
  const { event, buyer, lines, totalMinor, bookingFeeMinor, currency, refunds } = order;
  // A buyer gets back all that they paid
  const paid = formatPrice(totalMinor + bookingFeeMinor, currency);
  const cancelled = lines.length > 0 && lines.every((line) => line.cancelled);
  return (
    <Page showId={event.id}>
      <AllOrders />
      <div className={COLUMNS}>
        <div className="contents lg:block">
          <header>
            {/* An address is no name: in this size it breaks in the middle of a word */}
            <h1 className={NAME}>
              {buyer ? buyer.name || `Order ${order.reference}` : 'Box office'}
            </h1>
            {buyer && (
              <p className="mt-4 flex flex-wrap items-center gap-x-5 text-lg">
                <span className="break-all">{buyer.email ?? 'No email'}</span>
                {buyer.email && (
                  <CopyButton value={buyer.email} label={`Copy email: ${buyer.email}`} />
                )}
              </p>
            )}
            <p className="figures text-mute">
              {(!buyer || buyer.name) && `Order ${order.reference}, `}
              {formatWhen(order.createdAt, account.preferences)}
            </p>
            <p className="mt-8 flex flex-wrap items-end gap-x-5 lg:mt-12">
              <span className={`figures ${TOTAL}`}>{formatPrice(totalMinor, currency)}</span>
              <span
                className={`pb-[0.4em] text-xl font-bold ${order.refundRefused ? 'text-alert' : ''}`}
              >
                {orderStatus(order)}
              </span>
            </p>
            <div className="mt-6 grid gap-5">
              {outdated}
              <Standing order={order} onRetry={mayRetry ? onRetry : null} />
              {mayRefund && (
                <div>
                  <ConfirmButton
                    raised
                    danger
                    icon={<Return />}
                    title={`Refund ${paid}?`}
                    body={`It goes back to ${buyer?.email ?? 'the buyer'}${bookingFeeMinor > 0 ? ', booking fee included' : ''}. ${stopWorking(order.tickets)} This cannot be undone.`}
                    keep="Keep the order"
                    onConfirm={onRefund}
                    says={refundSays({
                      money: paid,
                      buyer: buyer?.email ?? 'the buyer',
                      tickets: order.tickets,
                    })}
                  >
                    {`Refund ${paid}`}
                  </ConfirmButton>
                </div>
              )}
              {(mayCancel || order.boxOffice) && order.status === ORDER_STATUS.SOLD && (
                <div className="flex flex-wrap items-center gap-x-6">
                  {mayCancel && <CancelOrder order={order} raised onDone={onCancelled} />}
                  {order.boxOffice && (
                    <PrintTickets orderId={order.id} reference={order.reference} />
                  )}
                </div>
              )}
            </div>
          </header>
          <div className="grid gap-14 max-lg:order-last lg:mt-16">
            <Payment order={order} />
            {refunds.length > 0 && <Refunds order={order} />}
          </div>
        </div>
        {lines.length > 0 && (
          <TicketObject
            event={{ ...event, venue: order.venue }}
            stock={cancelled ? TICKET_STOCK.CANCELLED : TICKET_STOCK.PRINTED}
          >
            <ul className="grid gap-4">
              {lines.map((line) => (
                <li key={line.id} className="flex items-end justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block leading-tight font-semibold opacity-85">
                      {sectionOf(line)}
                    </span>
                    <span
                      className={`display mt-1 block text-[1.625rem] ${line.cancelled ? 'line-through decoration-2' : ''}`}
                    >
                      {placeOf(line)}
                    </span>
                  </span>
                  <span className="grid shrink-0 justify-items-end gap-2">
                    {line.cancelled && (
                      <span className="stamp stamp-in label px-2 py-1">Cancelled</span>
                    )}
                    <span className="figures font-bold">
                      {formatPrice(line.priceMinor, currency)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </TicketObject>
        )}
      </div>
    </Page>
  );
};

const stopWorking = (tickets: number) =>
  tickets === 1
    ? '1 ticket stops working at once and the place goes back on sale.'
    : `${plural(tickets, 'ticket')} stop working at once and the places go back on sale.`;

/** What has become of the order, in a sentence, when its status alone would leave someone guessing. */
const Standing = ({
  order,
  onRetry,
}: {
  order: OrderDetails;
  onRetry: Props['onRetry'] | null;
}) => {
  const { status, lines, payment, totalMinor, event } = order;
  const tooLate = lines.length === 0 && (
    <Sentence>
      {event.cancelled
        ? 'The event is cancelled'
        : 'The payment arrived after the seats were let go'}
      , so nothing was sold and the money goes back.
    </Sentence>
  );
  if (order.refundRefused) {
    return (
      <>
        {tooLate}
        <Refused order={order} onRetry={onRetry} />
      </>
    );
  }
  switch (status) {
    case ORDER_STATUS.SOLD:
      return (
        payment === null &&
        totalMinor > 0 && (
          <Sentence>Paid outside Kataar, so give it back where it was paid.</Sentence>
        )
      );
    case ORDER_STATUS.REFUNDING:
      return (
        tooLate || (
          <Sentence>On its way back to the buyer. Banks usually take 5 to 7 working days.</Sentence>
        )
      );
    case ORDER_STATUS.REFUNDED:
      return tooLate;
    case ORDER_STATUS.CANCELLED:
      return (
        <Sentence>
          {totalMinor === 0
            ? 'The event is cancelled. The tickets were free, so there is no money to give back.'
            : 'The event is cancelled. This was paid outside Kataar, so give it back where it was paid.'}
        </Sentence>
      );
  }
};

/** `onRetry`: null for those who may not. */
const Refused = ({ order, onRetry }: { order: OrderDetails; onRetry: Props['onRetry'] | null }) => {
  const { busy, error, run } = useAction();
  const owed = owedIn(order);
  const provider = order.provider ? PROVIDERS[order.provider] : 'The payment company';
  return (
    <Notice
      tone={NOTICE_TONE.FAILED}
      title={error ? 'Refund not sent' : 'Refund refused'}
      action={
        onRetry && (
          <Button
            busy={busy}
            onClick={() =>
              void run(
                onRetry,
                retrySays({ money: owed, buyer: order.buyer?.email ?? 'the buyer' }),
              )
            }
          >
            Try the refund again
          </Button>
        )
      }
    >
      {error
        ? `${error} ${owed} is still owed to the buyer. Pressing again is safe: the money is sent once.`
        : refundRefused(provider, owed, onRetry !== null)}
    </Notice>
  );
};

const Sentence = ({ children }: { children: ReactNode }) => (
  <p className="max-w-xl text-lg leading-snug">{children}</p>
);

const outsideInWords = (totalMinor: number, boxOffice: OrderDetails['boxOffice']): string => {
  if (totalMinor === 0) {
    return boxOffice ? 'Given away at the box office' : 'Free tickets, no payment';
  }
  return boxOffice?.paidBy
    ? `Paid at the box office: ${PAID_BY_NAMES[boxOffice.paidBy]}`
    : "Sold outside Kataar's payments";
};

const Payment = ({
  order: { payment, boxOffice, totalMinor, bookingFeeMinor, currency, status, lines },
}: {
  order: OrderDetails;
}) => {
  if (!payment) {
    return (
      <Panel title="Payment">
        <p className="border-t border-line pt-4">{outsideInWords(totalMinor, boxOffice)}</p>
      </Panel>
    );
  }
  const { provider, providerPaymentId, feeMinor, gstMinor, yoursMinor } = payment;
  return (
    <Panel title="Payment">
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
            <Fact
              term="Booking fee"
              help={<Help about="the booking fee">{ABOUT_BOOKING_FEE}</Help>}
            >
              {formatMoney(bookingFeeMinor, currency)}
            </Fact>
            <Fact term="Your tickets">{formatMoney(totalMinor, currency)}</Fact>
          </>
        )}
        {/* With nothing sold there was no fee, and nothing to keep */}
        {lines.length > 0 && (
          <>
            <Fact term="Kataar's fee" help={<Help about="Kataar's fee">{ABOUT_MONEY.fee}</Help>}>
              {formatMoney(feeMinor, currency)}
            </Fact>
            <Fact
              term="GST on the fee"
              help={<Help about="GST on the fee">{ABOUT_MONEY.gst}</Help>}
            >
              {formatMoney(gstMinor, currency)}
            </Fact>
            <Fact term={status === ORDER_STATUS.SOLD ? 'Yours' : 'Yours, until the refund'}>
              <span className="text-xl">{formatMoney(yoursMinor, currency)}</span>
            </Fact>
          </>
        )}
      </dl>
    </Panel>
  );
};

const ABOUT_BOOKING_FEE =
  'What the buyer pays Kataar on top of your price, GST included. It is no part of your sales, and a refund gives it back to them.';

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

const Refunds = ({ order: { refunds } }: { order: OrderDetails }) => {
  const { account } = useAccount();
  const when = (iso: string) => formatWhen(iso, account.preferences);
  return (
    <Panel title="Refunds">
      <Rows>
        {refunds.map(
          ({
            id,
            amountMinor,
            currency,
            reason,
            status,
            createdAt,
            updatedAt,
            providerRefundId,
          }) => (
            <Row
              key={id}
              title={`${formatMoney(amountMinor, currency)}, ${REFUND_STATUS_NAMES[status].toLowerCase()}`}
              detail={
                <>
                  {REFUND_REASON_NAMES[reason]}. Asked {when(createdAt)}.
                  {updatedAt !== createdAt && ` Last change ${when(updatedAt)}.`}
                  {providerRefundId && <span className="block break-all">{providerRefundId}</span>}
                </>
              }
              action={
                providerRefundId && (
                  <CopyButton
                    value={providerRefundId}
                    label={`Copy refund number: ${providerRefundId}`}
                  />
                )
              }
            />
          ),
        )}
      </Rows>
    </Panel>
  );
};
