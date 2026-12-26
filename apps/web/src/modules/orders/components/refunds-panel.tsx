'use client';
import { CopyButton } from '@/common/components/copy-button';
import { Panel, Row, Rows } from '@/common/components/panel';
import { formatMoney } from '@/common/helpers/format';
import { REFUND_REASON_NAMES, REFUND_STATUS_NAMES } from '@/common/helpers/order-text';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { OrderDetails } from '@/common/types/services';

export const RefundsPanel = ({ refunds }: { refunds: OrderDetails['refunds'] }) => (
  <Panel title="Refunds">
    <Rows>
      {refunds.map((refund) => (
        <RefundRow key={refund.id} refund={refund} />
      ))}
    </Rows>
  </Panel>
);

const RefundRow = ({
  refund: { amountMinor, currency, reason, status, createdAt, updatedAt, providerRefundId },
}: {
  refund: OrderDetails['refunds'][number];
}) => {
  const { account } = useAccount();
  const formatTime = (iso: string) => formatWhen(iso, account.preferences);
  return (
    <Row
      title={`${formatMoney(amountMinor, currency)}, ${REFUND_STATUS_NAMES[status].toLowerCase()}`}
      detail={
        <>
          {REFUND_REASON_NAMES[reason]}. Asked {formatTime(createdAt)}.
          {updatedAt !== createdAt && ` Last change ${formatTime(updatedAt)}.`}
          {providerRefundId && <span className="block break-all">{providerRefundId}</span>}
        </>
      }
      action={
        providerRefundId && (
          <CopyButton value={providerRefundId} label={`Copy refund number: ${providerRefundId}`} />
        )
      }
    />
  );
};
