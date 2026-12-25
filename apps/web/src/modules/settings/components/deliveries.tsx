'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DELIVERY_STATE } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Mail } from '@/common/components/icons';
import { LongList } from '@/common/components/long-list';
import { Notice } from '@/common/components/notice';
import { Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { Tabs } from '@/common/components/tabs';
import { TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { BUTTON_SIZE, BUTTON_TONE, EMPTY_REASON, NOTICE_TONE } from '@/common/constants/looks';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { REFRESH_MS } from '@/common/hooks/use-answer';
import { useList } from '@/common/hooks/use-list';
import { webhookPath } from '@/modules/settings/components/webhooks';
import { sentAgain, testSent } from '@/modules/settings/helpers/says';
import { deliveryWords, EVENT_NAMES, hostOf } from '@/modules/settings/helpers/webhook-words';
import { deliveriesQuestion, sendAgain, sendTest } from '@/modules/settings/services/webhooks-api';
import type { Delivery, Webhook } from '@/modules/settings/types/services';

/** Someone who just sent something is watching for the answer. */
const WATCHING = { every: 3_000, for: 30_000 };

/** Trying an address out, and everything that was sent to it. */
export const Deliveries = ({
  webhook: { id, url, enabled, lastDelivery },
}: {
  webhook: Webhook;
}) => {
  const failedOnly = useSearchParams().get('state') === DELIVERY_STATE.FAILED;
  const testing = useAction();
  const [sentAt, setSentAt] = useState<number | null>(null);
  const isOnItsWay = (page: { data: Delivery[] } | undefined) =>
    page?.data.some(({ state }) => state === DELIVERY_STATE.WAITING) === true;
  const list = useList(deliveriesQuestion(id, failedOnly ? DELIVERY_STATE.FAILED : null), {
    every: (page) => isOnItsWay(page) && (sentAt === null ? REFRESH_MS : WATCHING.every),
  });
  const { pages, error, reload } = list;
  const deliveries = pages.flatMap(({ data }) => data);
  useEffect(() => {
    if (sentAt === null) {
      return;
    }
    const timer = setTimeout(() => setSentAt(null), WATCHING.for);
    return () => clearTimeout(timer);
  }, [sentAt]);

  const send = async (what: () => Promise<Delivery>) => {
    await what();
    setSentAt(Date.now());
    await reload();
  };
  const nothingDelivered =
    lastDelivery === null && !deliveries.some(({ state }) => state === DELIVERY_STATE.DELIVERED);
  return (
    <>
      <Panel title="Try it">
        <p className="mb-4 text-mute">Sends a made-up booking, marked as a test.</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            size={BUTTON_SIZE.SMALL}
            tone={nothingDelivered ? BUTTON_TONE.PLAIN : BUTTON_TONE.QUIET}
            disabled={!enabled}
            busy={testing.busy}
            onClick={() => void testing.run(() => send(() => sendTest(id)), testSent(hostOf(url)))}
          >
            Send a test
          </Button>
          {!enabled && <span className="text-mute">Turn it on first.</span>}
        </div>
        {testing.error && <Notice tone={NOTICE_TONE.FAILED}>{testing.error}</Notice>}
      </Panel>
      <Panel title="Deliveries">
        <Tabs
          label="Deliveries"
          tabs={[
            { name: 'All', href: webhookPath(id), current: !failedOnly },
            { name: 'Failed', href: `${webhookPath(id)}?state=failed`, current: failedOnly },
          ]}
        />
        <div className="mt-5">
          {(error || pages.length === 0) && (
            <Waiting what="the deliveries" error={error} onRetry={reload} lead>
              <RowsBlank rows={5} />
            </Waiting>
          )}
          {pages.length > 0 && deliveries.length === 0 && (
            <Nothing failedOnly={failedOnly && lastDelivery !== null} />
          )}
          <LongList list={list} shown={deliveries.length} what="deliveries">
            <Rows>
              {deliveries.map((delivery) => (
                <Line
                  key={delivery.id}
                  delivery={delivery}
                  host={hostOf(url)}
                  enabled={enabled}
                  onAgain={() => send(() => sendAgain(id, delivery.id))}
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

const Nothing = ({ failedOnly }: { failedOnly: boolean }) =>
  failedOnly ? (
    <Empty line={EMPTY_REASON.ALL_DONE} title="Nothing failed">
      What we sent has arrived, or is still being tried.
    </Empty>
  ) : (
    <Empty line={EMPTY_REASON.NOTHING_YET} title="Nothing sent yet">
      Send a test to see if your software answers.
    </Empty>
  );

const Line = ({
  delivery,
  host,
  enabled,
  onAgain,
}: {
  delivery: Delivery;
  host: string;
  enabled: boolean;
  onAgain(): Promise<void>;
}) => {
  const { account } = useAccount();
  const { busy, error, run } = useAction();
  const { text, alert } = deliveryWords(delivery);
  const when = formatWhen(delivery.createdAt, account.preferences);
  return (
    <Row
      title={
        <>
          {EVENT_NAMES[delivery.event]}{' '}
          <span className="figures font-normal text-mute">{when}</span>
        </>
      }
      detail={
        <>
          <span className={alert ? 'font-medium text-alert' : ''}>{text}</span>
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
            aria-label={`Send again: ${EVENT_NAMES[delivery.event]}, ${when}`}
            busy={busy}
            disabled={!enabled}
            onClick={() => void run(onAgain, sentAgain(host))}
          >
            <Mail />
            Send again
          </TextButton>
        )
      }
    />
  );
};
