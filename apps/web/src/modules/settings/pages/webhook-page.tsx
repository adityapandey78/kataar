'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { Trash } from '@/common/components/icons';
import { Missing } from '@/common/components/missing';
import { NoAccessHere } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Panel, RowsBlank } from '@/common/components/panel';
import { Strokes } from '@/common/components/strokes';
import { ActionLink, ConfirmButton, TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { Deliveries } from '@/modules/settings/components/deliveries';
import { WebhookForm } from '@/modules/settings/components/webhook-form';
import { addressRemoved, saved, turnedOff, turnedOn } from '@/modules/settings/helpers/says';
import { hostOf, withoutScheme } from '@/modules/settings/helpers/webhook-words';
import {
  removeWebhook,
  updateWebhook,
  webhookQuestion,
} from '@/modules/settings/services/webhooks-api';
import type { Webhook } from '@/modules/settings/types/services';

const DEVELOPERS = ROUTE.DEVELOPERS;

export const WebhookPage = ({ id }: { id: string }) => {
  return useAccount().can(PERMISSION.WEBHOOK_MANAGE) ? (
    <OneWebhook id={id} />
  ) : (
    <NoAccessHere to="developer settings" />
  );
};

const OneWebhook = ({ id }: { id: string }) => {
  const { data: loaded, error, reload } = useAnswer(webhookQuestion(id), { fresh: true });
  const [changed, setChanged] = useState<Webhook | null>(null);
  if (loaded === null) {
    return (
      <Missing as="h2" what="webhook" href={DEVELOPERS}>
        Developers
      </Missing>
    );
  }
  if (!loaded) {
    return (
      <div>
        <ActionLink href={DEVELOPERS}>Developers</ActionLink>
        <Waiting what="this webhook" error={error} onRetry={reload} lead>
          <p className="mt-2 mb-14 text-2xl font-bold">
            <Strokes w="18ch" />
          </p>
          <Panel title="Deliveries">
            <RowsBlank rows={5} />
          </Panel>
        </Waiting>
      </div>
    );
  }
  const webhook = changed ?? loaded;
  return (
    <>
      <Heading webhook={webhook} onChanged={setChanged} />
      <Deliveries key={String(webhook.enabled)} webhook={webhook} />
      <Panel title="Settings">
        <WebhookForm
          button="Save"
          says={saved}
          hint="The signing secret stays the same. If somebody else has it, remove this address and add a new one instead."
          values={webhook}
          onSave={async (values) => setChanged(await updateWebhook(id, values))}
        />
        <Remove webhook={webhook} />
      </Panel>
    </>
  );
};

const Heading = ({
  webhook: { id, url, enabled },
  onChanged,
}: {
  webhook: Webhook;
  onChanged(webhook: Webhook): void;
}) => {
  const { busy, error, run } = useAction();
  const turn = async (on: boolean) => onChanged(await updateWebhook(id, { enabled: on }));
  return (
    <section>
      <ActionLink href={DEVELOPERS}>Developers</ActionLink>
      <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] [overflow-wrap:anywhere]">
        {withoutScheme(url)}
      </h2>
      <div className="flex items-center gap-5">
        <output className="font-medium">{enabled ? 'On' : 'Off'}</output>
        {enabled ? (
          <ConfirmButton
            danger
            title={`Turn off ${hostOf(url)}?`}
            body="Bookings made while it is off are not sent, and not sent later either."
            keep="Keep it on"
            says={turnedOff(hostOf(url))}
            onConfirm={() => turn(false)}
          >
            Turn off
          </ConfirmButton>
        ) : (
          <TextButton busy={busy} onClick={() => void run(() => turn(true), turnedOn(hostOf(url)))}>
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

const Remove = ({ webhook: { id, url } }: { webhook: Webhook }) => {
  const router = useRouter();
  return (
    <ConfirmButton
      danger
      icon={<Trash />}
      title={`Remove ${hostOf(url)}?`}
      body="Nothing more is sent to it, and its deliveries are no longer listed. This cannot be undone."
      confirmLabel="Remove"
      says={addressRemoved(hostOf(url))}
      onConfirm={() => removeWebhook(id)}
      leave={() => router.push(DEVELOPERS)}
    >
      Remove this address
    </ConfirmButton>
  );
};
