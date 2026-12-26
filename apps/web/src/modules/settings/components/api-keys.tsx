'use client';
import { useState } from 'react';
import { Key } from '@/common/components/icons';
import { NothingYet, Panel, Row, Rows, BlankRows } from '@/common/components/panel';
import { SecretOnce } from '@/common/components/secret-once';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { TextLink } from '@/common/components/text-link';
import { LoadingOrError } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { NewApiKeyForm } from '@/modules/settings/components/new-api-key-form';
import { keyRevoked } from '@/modules/settings/helpers/settings-messages';
import { apiKeysQuery, revokeApiKey } from '@/modules/settings/services/developers-api';
import type { ApiKey } from '@/modules/settings/types/services';

export const ApiKeys = () => {
  const { data: keys, error, reload } = useApiQuery(apiKeysQuery);
  const [isNaming, setIsNaming] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  return (
    <Panel
      title="API keys"
      aside={
        !isNaming &&
        !secret && (
          <TextButton className="text-ink" onClick={() => setIsNaming(true)}>
            <Key />
            New key
          </TextButton>
        )
      }
    >
      <p className="mb-5 text-mute">
        A key lets your own software sell, refund and read orders. Keep it out of websites and apps.{' '}
        <TextLink href={ROUTE.DOCS}>How the API works</TextLink>
      </p>
      {isNaming && (
        <NewApiKeyForm
          onCancel={() => setIsNaming(false)}
          onFailed={reload}
          onCreated={(newSecret) => {
            setIsNaming(false);
            setSecret(newSecret);
            void reload();
          }}
        />
      )}
      {secret && (
        <SecretOnce secret={secret} name="The new API key" onSaved={() => setSecret(null)}>
          Copy this key now. It is not shown again.
        </SecretOnce>
      )}
      {(error || !keys) && (
        <LoadingOrError what="your keys" error={error} onRetry={reload} isMain>
          <BlankRows rows={2} />
        </LoadingOrError>
      )}
      {keys?.length === 0 && (
        <NothingYet title="No keys yet">You only need one to connect your own software.</NothingYet>
      )}
      <Rows>
        {keys?.map((apiKey) => (
          <ApiKeyRow key={apiKey.id} apiKey={apiKey} onRevoked={reload} />
        ))}
      </Rows>
    </Panel>
  );
};

const ApiKeyRow = ({
  apiKey: { id, name, start, createdAt, lastRequest },
  onRevoked,
}: {
  apiKey: ApiKey;
  onRevoked(): Promise<void>;
}) => {
  const { account } = useAccount();
  const formatTime = (iso: string) => formatWhen(iso, account.preferences);
  const lastUse = lastRequest ? `Last used ${formatTime(lastRequest)}.` : 'Never used.';
  return (
    <Row
      title={name || 'API key'}
      detail={`${start}... Created ${formatTime(createdAt)}. ${lastUse}`}
      action={
        <ConfirmButton
          danger
          label={`Revoke ${name}`}
          title={`Revoke ${name || 'this key'}?`}
          body="Whatever uses this key stops working within a few seconds. This cannot be undone."
          messages={keyRevoked(name ?? '')}
          onConfirm={() => revokeApiKey(id).then(onRevoked)}
        >
          Revoke
        </ConfirmButton>
      }
    />
  );
};
