'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type Json, type NewWebhook, WEBHOOK_EVENTS, WEBHOOK_RETRY_DAYS } from '@kataar/shared';
import { NothingYet, Panel, Rows, BlankRows } from '@/common/components/panel';
import { SecretOnce } from '@/common/components/secret-once';
import { TextButton } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { WebhookForm } from '@/modules/settings/components/webhook-form';
import { addressAdded } from '@/modules/settings/helpers/settings-messages';
import { webhookPath } from '@/modules/settings/helpers/webhook-path';
import {
  WEBHOOK_EVENT_NAMES,
  webhookStatusText,
  removeScheme,
} from '@/modules/settings/helpers/webhook-text';
import { createWebhook, webhooksQuery } from '@/modules/settings/services/webhooks-api';
import type { Webhook } from '@/modules/settings/types/services';

export const Webhooks = () => {
  const router = useRouter();
  const { data: webhooks, error, reload } = useApiQuery(webhooksQuery);
  const [isAdding, setIsAdding] = useState(false);
  const [created, setCreated] = useState<Json<NewWebhook> | null>(null);
  return (
    <Panel
      title="Webhooks"
      aside={
        !isAdding &&
        !created && (
          <TextButton className="text-ink" onClick={() => setIsAdding(true)}>
            Add an address
          </TextButton>
        )
      }
    >
      <p className="mb-5 text-mute">
        We tell your software the moment something is booked or cancelled. If it does not answer, we
        keep trying for {WEBHOOK_RETRY_DAYS} days.
      </p>
      {isAdding && (
        <WebhookForm
          takesFocus
          buttonLabel="Add address"
          getMessages={addressAdded}
          initialValues={{ url: '', events: [...WEBHOOK_EVENTS] }}
          onSave={async (values) => {
            // Also when no answer came: then the list tells whether it was added
            setCreated(await createWebhook(values).finally(reload));
            setIsAdding(false);
          }}
        >
          <TextButton onClick={() => setIsAdding(false)}>Cancel</TextButton>
        </WebhookForm>
      )}
      {created && (
        <SecretOnce
          secret={created.secret}
          name="The signing secret"
          onSaved={() => router.push(webhookPath(created.id))}
        >
          Copy this signing secret now. It is not shown again. With it your software can check that
          a message is really from Kataar.
        </SecretOnce>
      )}
      {(error || !webhooks) && (
        <LoadingOrError what="your addresses" error={error} onRetry={reload}>
          <BlankRows rows={2} />
        </LoadingOrError>
      )}
      {webhooks?.length === 0 && !isAdding && (
        <NothingYet title="No addresses yet">
          Add one, and we tell your software about every order and refund.
        </NothingYet>
      )}
      <Rows>
        {webhooks?.map((webhook) => (
          <WebhookRow key={webhook.id} webhook={webhook} />
        ))}
      </Rows>
    </Panel>
  );
};

const WebhookRow = ({ webhook }: { webhook: Webhook }) => {
  const { account } = useAccount();
  const { text, needsAttention } = webhookStatusText(webhook, (iso) =>
    formatWhen(iso, account.preferences),
  );
  return (
    <li>
      <Link href={webhookPath(webhook.id)} className="group block py-3.5">
        <span className="block text-[1.0625rem] font-bold [overflow-wrap:anywhere] group-hover:underline">
          {removeScheme(webhook.url)}
        </span>
        <span className="block text-mute">
          {listEvents(webhook.events)}.{' '}
          <span className={needsAttention ? 'font-medium text-alert' : ''}>{text}</span>
        </span>
      </Link>
    </li>
  );
};

/** "Booking confirmed, booking cancelled" */
const listEvents = (events: Webhook['events']) => {
  const names = events.map((event) => WEBHOOK_EVENT_NAMES[event]).join(', ');
  return names.slice(0, 1) + names.slice(1).toLowerCase();
};
