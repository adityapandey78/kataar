'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type Json, type NewWebhook, WEBHOOK_EVENTS, WEBHOOK_RETRY_DAYS } from '@kataar/shared';
import { NothingYet, Panel, Rows, RowsBlank } from '@/common/components/panel';
import { SecretOnce } from '@/common/components/secret-once';
import { TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { WebhookForm } from '@/modules/settings/components/webhook-form';
import { addressAdded } from '@/modules/settings/helpers/says';
import { EVENT_NAMES, howItIsDoing, withoutScheme } from '@/modules/settings/helpers/webhook-words';
import { createWebhook, webhooksQuestion } from '@/modules/settings/services/webhooks-api';
import type { Webhook } from '@/modules/settings/types/services';

export const webhookPath = (id: string) => `${ROUTE.DEVELOPERS}/webhooks/${id}`;

export const Webhooks = () => {
  const router = useRouter();
  const { data: webhooks, error, reload } = useAnswer(webhooksQuestion);
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<Json<NewWebhook> | null>(null);
  return (
    <Panel
      title="Webhooks"
      aside={
        !adding &&
        !created && (
          <TextButton className="text-ink" onClick={() => setAdding(true)}>
            Add an address
          </TextButton>
        )
      }
    >
      <p className="mb-5 text-mute">
        We tell your software the moment something is booked or cancelled. If it does not answer, we
        keep trying for {WEBHOOK_RETRY_DAYS} days.
      </p>
      {adding && (
        <WebhookForm
          focus
          button="Add address"
          says={addressAdded}
          values={{ url: '', events: [...WEBHOOK_EVENTS] }}
          onSave={async (values) => {
            // Also when no answer came: then the list tells whether it was added
            setCreated(await createWebhook(values).finally(reload));
            setAdding(false);
          }}
        >
          <TextButton onClick={() => setAdding(false)}>Cancel</TextButton>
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
        <Waiting what="your addresses" error={error} onRetry={reload}>
          <RowsBlank rows={2} />
        </Waiting>
      )}
      {webhooks?.length === 0 && !adding && (
        <NothingYet title="No addresses yet">
          Add one, and we tell your software about every order and refund.
        </NothingYet>
      )}
      <Rows>
        {webhooks?.map((webhook) => (
          <Address key={webhook.id} webhook={webhook} />
        ))}
      </Rows>
    </Panel>
  );
};

const Address = ({ webhook }: { webhook: Webhook }) => {
  const { account } = useAccount();
  const { text, alert } = howItIsDoing(webhook, (iso) => formatWhen(iso, account.preferences));
  return (
    <li>
      <Link href={webhookPath(webhook.id)} className="group block py-3.5">
        <span className="block text-[1.0625rem] font-bold [overflow-wrap:anywhere] group-hover:underline">
          {withoutScheme(webhook.url)}
        </span>
        <span className="block text-mute">
          {webhook.events
            .map((event, i) => (i === 0 ? EVENT_NAMES[event] : EVENT_NAMES[event].toLowerCase()))
            .join(', ')}
          . <span className={alert ? 'font-medium text-alert' : ''}>{text}</span>
        </span>
      </Link>
    </li>
  );
};
