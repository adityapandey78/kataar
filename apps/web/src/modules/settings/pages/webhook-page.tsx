'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { Trash } from '@/common/components/icons';
import { Missing } from '@/common/components/missing';
import { NoAccessHere } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Panel, BlankRows } from '@/common/components/panel';
import { ActionLink, ConfirmButton, TextButton } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { WebhookDeliveries } from '@/modules/settings/components/webhook-deliveries';
import { WebhookForm } from '@/modules/settings/components/webhook-form';
import {
  addressRemoved,
  saveMessages,
  webhookTurnedOff,
  webhookTurnedOn,
} from '@/modules/settings/helpers/settings-messages';
import { getHost, removeScheme } from '@/modules/settings/helpers/webhook-text';
import {
  removeWebhook,
  updateWebhook,
  webhookQuery,
} from '@/modules/settings/services/webhooks-api';
import type { Webhook } from '@/modules/settings/types/services';

export const WebhookPage = ({ id }: { id: string }) => {
  return useAccount().can(PERMISSION.WEBHOOK_MANAGE) ? (
    <WebhookDetails id={id} />
  ) : (
    <NoAccessHere to="developer settings" />
  );
};

const WebhookDetails = ({ id }: { id: string }) => {
  const { data: loaded, error, reload } = useApiQuery(webhookQuery(id), { skipCache: true });
  const [saved, setSaved] = useState<Webhook | null>(null);
  if (loaded === null) {
    return (
      <Missing as="h2" what="webhook" href={ROUTE.DEVELOPERS}>
        Developers
      </Missing>
    );
  }
  if (!loaded) {
    return (
      <div>
        <ActionLink href={ROUTE.DEVELOPERS}>Developers</ActionLink>
        <LoadingOrError what="this webhook" error={error} onRetry={reload} isMain>
          <BlankWebhook />
        </LoadingOrError>
      </div>
    );
  }
  const webhook = saved ?? loaded;
  return (
    <>
      <Heading webhook={webhook} onChanged={setSaved} />
      <WebhookDeliveries key={String(webhook.enabled)} webhook={webhook} />
      <Panel title="Settings">
        <WebhookForm
          buttonLabel="Save"
          getMessages={saveMessages}
          urlHint="The signing secret stays the same. If somebody else has it, remove this address and add a new one instead."
          initialValues={webhook}
          onSave={async (values) => setSaved(await updateWebhook(id, values))}
        />
        <RemoveButton webhook={webhook} />
      </Panel>
    </>
  );
};

const BlankWebhook = () => (
  <>
    <p className="mt-2 mb-14 text-2xl font-bold">
      <BlankText width="18ch" />
    </p>
    <Panel title="Deliveries">
      <BlankRows rows={5} />
    </Panel>
  </>
);

const Heading = ({
  webhook: { id, url, enabled },
  onChanged,
}: {
  webhook: Webhook;
  onChanged(webhook: Webhook): void;
}) => {
  const { busy, error, run } = useAction();
  const host = getHost(url);
  const setEnabled = async (isEnabled: boolean) =>
    onChanged(await updateWebhook(id, { enabled: isEnabled }));
  return (
    <section>
      <ActionLink href={ROUTE.DEVELOPERS}>Developers</ActionLink>
      <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] [overflow-wrap:anywhere]">
        {removeScheme(url)}
      </h2>
      <div className="flex items-center gap-5">
        <output className="font-medium">{enabled ? 'On' : 'Off'}</output>
        {enabled ? (
          <ConfirmButton
            danger
            title={`Turn off ${host}?`}
            body="Bookings made while it is off are not sent, and not sent later either."
            cancelLabel="Keep it on"
            messages={webhookTurnedOff(host)}
            onConfirm={() => setEnabled(false)}
          >
            Turn off
          </ConfirmButton>
        ) : (
          <TextButton
            busy={busy}
            onClick={() => void run(() => setEnabled(true), webhookTurnedOn(host))}
          >
            Turn on
          </TextButton>
        )}
      </div>
      {!enabled && (
        <p className="text-mute">Bookings made now are not sent, and are not sent later either.</p>
      )}
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </section>
  );
};

const RemoveButton = ({ webhook: { id, url } }: { webhook: Webhook }) => {
  const router = useRouter();
  const host = getHost(url);
  return (
    <ConfirmButton
      danger
      icon={<Trash />}
      title={`Remove ${host}?`}
      body="Nothing more is sent to it, and its deliveries are no longer listed. This cannot be undone."
      confirmLabel="Remove"
      messages={addressRemoved(host)}
      onConfirm={() => removeWebhook(id)}
      navigate={() => router.push(ROUTE.DEVELOPERS)}
    >
      Remove this address
    </ConfirmButton>
  );
};
