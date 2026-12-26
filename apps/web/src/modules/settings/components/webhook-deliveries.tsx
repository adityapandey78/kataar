'use client';
import { useSearchParams } from 'next/navigation';
import { DELIVERY_STATE } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { LongList } from '@/common/components/long-list';
import { BlankRows, Panel, Rows } from '@/common/components/panel';
import { Tabs } from '@/common/components/tabs';
import { LoadingOrError } from '@/common/components/waiting';
import { EMPTY_REASON } from '@/common/constants/looks';
import { DeliveryRow } from '@/modules/settings/components/delivery-row';
import { WebhookTestPanel } from '@/modules/settings/components/webhook-test-panel';
import { webhookPath } from '@/modules/settings/helpers/webhook-path';
import { getHost } from '@/modules/settings/helpers/webhook-text';
import { useDeliveries } from '@/modules/settings/hooks/use-deliveries';
import { resendDelivery, sendTest } from '@/modules/settings/services/webhooks-api';
import type { Webhook } from '@/modules/settings/types/services';

export const WebhookDeliveries = ({
  webhook: { id, url, enabled, lastDelivery },
}: {
  webhook: Webhook;
}) => {
  const showsOnlyFailed = useSearchParams().get('state') === DELIVERY_STATE.FAILED;
  const { list, deliveries, sendAndWatch } = useDeliveries(id, showsOnlyFailed);
  const { pages, error, reload } = list;
  const host = getHost(url);
  const hasDelivered =
    lastDelivery !== null || deliveries.some(({ state }) => state === DELIVERY_STATE.DELIVERED);
  return (
    <>
      <WebhookTestPanel
        host={host}
        isEnabled={enabled}
        isFirstStep={!hasDelivered}
        onSendTest={() => sendAndWatch(() => sendTest(id))}
      />
      <Panel title="Deliveries">
        <Tabs
          label="Deliveries"
          tabs={[
            { name: 'All', href: webhookPath(id), current: !showsOnlyFailed },
            {
              name: 'Failed',
              href: `${webhookPath(id)}?state=${DELIVERY_STATE.FAILED}`,
              current: showsOnlyFailed,
            },
          ]}
        />
        <div className="mt-5">
          {(error || pages.length === 0) && (
            <LoadingOrError what="the deliveries" error={error} onRetry={reload} isMain>
              <BlankRows rows={5} />
            </LoadingOrError>
          )}
          {pages.length > 0 && deliveries.length === 0 && (
            <NoDeliveries hasOthers={showsOnlyFailed && lastDelivery !== null} />
          )}
          <LongList list={list} shown={deliveries.length} what="deliveries">
            <Rows>
              {deliveries.map((delivery) => (
                <DeliveryRow
                  key={delivery.id}
                  delivery={delivery}
                  host={host}
                  isEnabled={enabled}
                  onResend={() => sendAndWatch(() => resendDelivery(id, delivery.id))}
                />
              ))}
            </Rows>
          </LongList>
          {deliveries.length > 0 && (
            <p className="mt-5 text-[0.9375rem] text-mute">
              Your software may get the same booking twice, so it should check the id.
            </p>
          )}
        </div>
      </Panel>
    </>
  );
};

/** `hasOthers`: something was sent, but none of it failed. */
const NoDeliveries = ({ hasOthers }: { hasOthers: boolean }) =>
  hasOthers ? (
    <Empty reason={EMPTY_REASON.ALL_DONE} title="Nothing failed">
      What we sent has arrived, or is still being tried.
    </Empty>
  ) : (
    <Empty reason={EMPTY_REASON.NOTHING_YET} title="Nothing sent yet">
      Send a test to see if your software answers.
    </Empty>
  );
