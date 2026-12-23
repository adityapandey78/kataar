'use client';
import type { ReactNode } from 'react';
import { Button } from '@/common/components/button';
import { CopyButton } from '@/common/components/copy-button';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { Strokes } from '@/common/components/strokes';
import { ActionLink, ConfirmButton } from '@/common/components/text-button';
import { BlankTicket, placeOf, sectionOf, TicketObject } from '@/common/components/ticket';
import { formatMoney, formatPrice, plural } from '@/common/helpers/format';
import { orderStatus, PROVIDERS, REFUND_REASON_NAMES, REFUND_STATUS_NAMES } from '@/common/helpers/order-words';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import type { OrderDetails } from '@/common/services/sales';

const COLUMNS = 'grid grid-cols-1 items-start gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_25rem]';
const NAME = 'display text-[clamp(2.75rem,12.5vw,4.25rem)] break-words lg:text-[6rem]';
const TOTAL = 'display text-[clamp(4rem,20vw,6rem)] lg:text-[8.5rem]';

export const AllOrders = () => (
  <ActionLink href="/dashboard/orders" className="-mt-4 mb-4">
    All orders
  </ActionLink>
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
  /** Shown when the order could not be read again. */
  outdated: ReactNode;
  onRefund(): Promise<unknown>;
  /** Sends what was refused once more. */
  onRetry(): Promise<unknown>;
}

export function OrderScreen({ order, mayRefund, mayRetry, outdated, onRefund, onRetry }: Props) {
  const { account } = useAccount();
  const { event, buyer, lines, totalMinor, currency, refunds } = order;
  const total = formatPrice(totalMinor, currency);
  const cancelled = lines.length > 0 && lines.every((line) => line.cancelled);
  return (
    <Page showId={event.id}>
      <AllOrders />
      <div className={COLUMNS}>
        <div className="contents lg:block">
          <header>
            {/* An address is no name: in this size it breaks in the middle of a word */}
            <h1 className={NAME}>{buyer ? buyer.name || `Order ${order.reference}` : 'Box office'}</h1>
            {buyer && (
              <p className="mt-4 flex flex-wrap items-center gap-x-5 text-lg">
                <span className="break-all">{buyer.email}</span>
                <CopyButton value={buyer.email} label={`Copy ${buyer.email}`} />
              </p>
            )}
            <p className="figures text-mute">
              {(!buyer || buyer.name) && `Order ${order.reference}, `}
              {formatWhen(order.createdAt, account.preferences)}
            </p>
            <p className="mt-8 flex flex-wrap items-end gap-x-5 lg:mt-12">
              <span className={`figures ${TOTAL}`}>{total}</span>
              <span className={`pb-[0.4em] text-xl font-bold ${order.refundRefused ? 'text-alert' : ''}`}>{orderStatus(order)}</span>
            </p>
            <div className="mt-6 grid gap-5">
              {outdated}
              <Standing order={order} />
              {mayRetry && <Retry onRetry={onRetry} />}
              {mayRefund && (
                <div>
                  <ConfirmButton
                    raised
                    danger
                    title={`Refund ${total}?`}
                    body={`It goes back to ${buyer?.email ?? 'the buyer'}. ${stopWorking(order.tickets)} This cannot be undone.`}
                    keep="Keep the order"
                    onConfirm={onRefund}
                  >
                    {`Refund ${total}`}
                  </ConfirmButton>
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
          <TicketObject event={{ ...event, venue: order.venue }} stock={cancelled ? 'void' : 'printed'}>
            <ul className="grid gap-4">
              {lines.map((line) => (
                <li key={line.id} className="flex items-end justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block leading-tight font-semibold opacity-85">
                      {sectionOf(line)}
                    </span>
                    <span className={`display mt-1 block text-[1.625rem] ${line.cancelled ? 'line-through decoration-2' : ''}`}>{placeOf(line)}</span>
                  </span>
                  <span className="grid shrink-0 justify-items-end gap-2">
                    {line.cancelled && <span className="stamp stamp-in label px-2 py-1">Cancelled</span>}
                    <span className="figures font-bold">{formatPrice(line.priceMinor, currency)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </TicketObject>
        )}
      </div>
    </Page>
  );
}

const stopWorking = (tickets: number) => (tickets === 1 ? '1 ticket stops working at once and the place goes back on sale.' : `${plural(tickets, 'ticket')} stop working at once and the places go back on sale.`);

/** What has become of the order, in a sentence, when its status alone would leave someone guessing. */
function Standing({ order }: { order: OrderDetails }) {
  const { status, refundRefused, lines, provider, refunds, currency, payment, totalMinor } = order;
  const tooLate = lines.length === 0 && <Sentence>The payment arrived after the seats were let go, so nothing was sold and the money goes back.</Sentence>;
  if (refundRefused) {
    const owed = refunds.filter((refund) => refund.status === 'failed').reduce((sum, refund) => sum + refund.amountMinor, 0);
    return (
      <>
        {tooLate}
        <Notice error>
          {provider ? PROVIDERS[provider] : 'The payment company'} refused this refund. {formatMoney(owed, currency)} is still owed to the buyer, and is counted under Money.
        </Notice>
      </>
    );
  }
  switch (status) {
    case 'sold':
      return payment === null && totalMinor > 0 && <Sentence>Paid outside Kataar, so give it back where it was paid.</Sentence>;
    case 'refunding':
      return tooLate || <Sentence>On its way back to the buyer. Banks usually take 5 to 7 working days.</Sentence>;
    case 'refunded':
      return tooLate;
  }
}

function Retry({ onRetry }: Pick<Props, 'onRetry'>) {
  const { busy, error, run } = useAction();
  return (
    <div className="grid justify-items-start gap-3">
      <Button busy={busy} onClick={() => void run(onRetry)}>
        Try the refund again
      </Button>
      {error && <Notice error>{error}</Notice>}
    </div>
  );
}

const Sentence = ({ children }: { children: ReactNode }) => <p className="max-w-xl text-lg leading-snug">{children}</p>;

function Payment({ order: { payment, totalMinor, currency, status, lines } }: { order: OrderDetails }) {
  if (!payment) {
    return (
      <Panel title="Payment">
        <p className="border-t border-line pt-4">{totalMinor === 0 ? 'Free tickets, no payment' : "Sold outside Kataar's payments"}</p>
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
              <CopyButton value={providerPaymentId} label={`Copy payment ${providerPaymentId}`} />
            </span>
          )}
        </Fact>
        <Fact term="Total">{formatMoney(totalMinor, currency)}</Fact>
        {/* With nothing sold there was no fee, and nothing to keep */}
        {lines.length > 0 && (
          <>
            <Fact term="Kataar's fee">{formatMoney(feeMinor, currency)}</Fact>
            <Fact term="GST on the fee">{formatMoney(gstMinor, currency)}</Fact>
            <Fact term={status === 'sold' ? 'Yours' : 'Yours, until the refund'}>
              <span className="text-xl">{formatMoney(yoursMinor, currency)}</span>
            </Fact>
          </>
        )}
      </dl>
    </Panel>
  );
}

const Fact = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-6 py-3">
    <dt className="shrink-0">{term}</dt>
    <dd className="figures grid justify-items-end text-right font-bold">{children}</dd>
  </div>
);

function Refunds({ order: { refunds } }: { order: OrderDetails }) {
  const { account } = useAccount();
  const when = (iso: string) => formatWhen(iso, account.preferences);
  return (
    <Panel title="Refunds">
      <Rows>
        {refunds.map(({ id, amountMinor, currency, reason, status, createdAt, updatedAt, providerRefundId }) => (
          <Row
            key={id}
            title={`${formatMoney(amountMinor, currency)}, ${REFUND_STATUS_NAMES[status].toLowerCase()}`}
            detail={
              <>
                {REFUND_REASON_NAMES[reason]}. Asked {when(createdAt)}.{updatedAt !== createdAt && ` Last change ${when(updatedAt)}.`}
                {providerRefundId && <span className="block break-all">{providerRefundId}</span>}
              </>
            }
            action={providerRefundId && <CopyButton value={providerRefundId} label={`Copy refund ${providerRefundId}`} />}
          />
        ))}
      </Rows>
    </Panel>
  );
}
