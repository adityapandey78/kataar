import { Return } from '@/common/components/icons';
import { ConfirmButton } from '@/common/components/text-button';
import { cancelBody, cancelSays } from '@/common/helpers/order-words';
import { cancelOrder } from '@/common/services/sales';
import type { CancellableOrder } from '@/common/types/helpers';

/** For an order that was not paid through Kataar: sold at the box office, or free. `onDone` runs only once it is certain. */
export const CancelOrder = ({
  order,
  raised,
  onDone,
}: {
  order: CancellableOrder;
  raised?: boolean;
  onDone(): unknown;
}) => (
  <ConfirmButton
    raised={raised}
    danger
    icon={<Return />}
    label={`Cancel order ${order.reference}`}
    title={`Cancel order ${order.reference}?`}
    body={cancelBody(order)}
    confirmLabel="Cancel the order"
    keep="Keep it"
    onConfirm={() => cancelOrder(order.id).then(onDone)}
    says={cancelSays(order)}
  >
    Cancel order
  </ConfirmButton>
);
