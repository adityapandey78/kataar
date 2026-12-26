import { REFUND_STATUS } from '@kataar/shared';
import { Rows } from '@/common/components/panel';
import { formatDay, formatMoney } from '@/common/helpers/format';
import type { MyRefund } from '@/common/types/services';
import { refundReasonText, refundStatusText } from '@/modules/tickets/helpers/refund-text';

export const RefundList = ({ refunds }: { refunds: MyRefund[] }) => {
  if (refunds.length === 0) {
    return null;
  }
  return (
    <section>
      <h2 className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:text-3xl">Money coming back</h2>
      <Rows>
        {refunds.map((refund) => (
          <RefundRow key={refund.id} refund={refund} />
        ))}
      </Rows>
    </section>
  );
};

const RefundRow = ({ refund }: { refund: MyRefund }) => {
  const { store, event, amountMinor, currency, reason, status, createdAt, updatedAt } = refund;
  return (
    <li className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <p className="display text-4xl">{formatMoney(amountMinor, currency)}</p>
      <div className="leading-snug">
        <p className="font-bold">
          {event.name}, {store.name}
        </p>
        <p className={status === REFUND_STATUS.FAILED ? 'text-alert' : ''}>
          {refundStatusText(status, formatDeviceDay(updatedAt), store.name)}
        </p>
        <p className="mt-1 text-mute">
          {refundReasonText(reason, store.name, event.cancelled)} Asked on{' '}
          {formatDeviceDay(createdAt)}.
        </p>
      </div>
    </li>
  );
};

/** As this device reads dates: unlike an event, a refund happens nowhere in particular. */
const formatDeviceDay = (iso: string) =>
  formatDay(iso, Intl.DateTimeFormat().resolvedOptions().timeZone);
