'use client';
import { DELIVERY_STATE } from '@kataar/shared';
import { Mail } from '@/common/components/icons';
import { Row } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { deliverySentAgain } from '@/modules/settings/helpers/settings-messages';
import { deliveryStatusText, WEBHOOK_EVENT_NAMES } from '@/modules/settings/helpers/webhook-text';
import type { Delivery } from '@/modules/settings/types/services';

export const DeliveryRow = ({
  delivery,
  host,
  isEnabled,
  onResend,
}: {
  delivery: Delivery;
  host: string;
  isEnabled: boolean;
  onResend(): Promise<void>;
}) => {
  const { account } = useAccount();
  const { busy, error, run } = useAction();
  const eventName = WEBHOOK_EVENT_NAMES[delivery.event];
  const time = formatWhen(delivery.createdAt, account.preferences);
  const { text, needsAttention } = deliveryStatusText(delivery);
  return (
    <Row
      title={
        <>
          {eventName} <span className="figures font-normal text-mute">{time}</span>
        </>
      }
      detail={
        <>
          <span className={needsAttention ? 'font-medium text-alert' : ''}>{text}</span>
          {error && (
            <span role="alert" className="block font-medium text-alert">
              {error}
            </span>
          )}
        </>
      }
      action={
        delivery.state !== DELIVERY_STATE.WAITING && (
          <TextButton
            aria-label={`Send again: ${eventName}, ${time}`}
            busy={busy}
            disabled={!isEnabled}
            onClick={() => void run(onResend, deliverySentAgain(host))}
          >
            <Mail />
            Send again
          </TextButton>
        )
      }
    />
  );
};
