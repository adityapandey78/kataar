import { REFUND_STATUS } from '@kataar/shared';
import { formatDay, formatMoney } from '@/common/helpers/format';
import type { MyRefund } from '@/common/services/my-tickets';
import { whereRefundIs, whyRefunded } from '@/modules/tickets/helpers/refund-words';

/** Dates as this device reads them: unlike a show, a refund happens nowhere in particular. */
const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const MoneyBack = ({ refunds }: { refunds: MyRefund[] }) => {
  if (refunds.length === 0) {
    return null;
  }
  return (
    <section>
      <h2 className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:text-3xl">Money coming back</h2>
      <ul className="divide-y divide-line border-y border-line">
        {refunds.map(
          ({ id, store, event, amountMinor, currency, reason, status, createdAt, updatedAt }) => (
            <li key={id} className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <p className="display text-4xl">{formatMoney(amountMinor, currency)}</p>
              <div className="leading-snug">
                <p className="font-bold">
                  {event.name}, {store.name}
                </p>
                <p className={status === REFUND_STATUS.FAILED ? 'text-alert' : ''}>
                  {whereRefundIs(status, formatDay(updatedAt, here()), store.name)}
                </p>
                <p className="mt-1 text-mute">
                  {whyRefunded(reason, store.name, event.cancelled)} Asked on{' '}
                  {formatDay(createdAt, here())}.
                </p>
              </div>
            </li>
          ),
        )}
      </ul>
    </section>
  );
};
