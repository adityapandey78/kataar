'use client';
import { type SubmitEvent, useState } from 'react';
import { MAX_API_KEY_NAME } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { SecretOnce } from '@/common/components/secret-once';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { TextLink } from '@/common/components/text-link';
import { Waiting } from '@/common/components/waiting';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';
import { ApiError } from '@/common/services/api';
import { createApiKey, fetchApiKeys, revokeApiKey } from '@/modules/settings/services/developers-api';

/** A key may have been made without our seeing it, and nobody can ever read it again. */
const explain = (error: unknown) => (error instanceof ApiError ? error.message : 'We could not tell whether a key was made. If a new one is in the list, revoke it: its secret is gone.');

export function ApiKeys() {
  const { account } = useAccount();
  const { data: keys, error, reload } = useLoaded(fetchApiKeys);
  const [naming, setNaming] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [revoked, setRevoked] = useState<string | null>(null);
  const when = (iso: string) => formatWhen(iso, account.preferences);
  return (
    <Panel
      title="API keys"
      aside={
        !naming &&
        !secret && (
          <TextButton className="text-ink" onClick={() => setNaming(true)}>
            New key
          </TextButton>
        )
      }
    >
      <p className="mb-5 text-mute">A key lets your own software sell, refund and read orders. Keep it out of websites and apps. <TextLink href="/docs">How the API works</TextLink></p>
      {naming && (
        <NewKey
          onCancel={() => setNaming(false)}
          onFailed={reload}
          onCreated={(key) => {
            setNaming(false);
            setSecret(key);
            void reload();
          }}
        />
      )}
      {secret && (
        <SecretOnce secret={secret} name="The new API key" onSaved={() => setSecret(null)}>
          Copy this key now. It is not shown again.
        </SecretOnce>
      )}
      <output className="block font-medium empty:hidden">{revoked && `${revoked} no longer works`}</output>
      {(error || !keys) && (
        <Waiting what="your keys" error={error} onRetry={reload} lead>
          <RowsBlank rows={2} />
        </Waiting>
      )}
      {keys?.length === 0 && <NothingYet title="No keys yet">You only need one to connect your own software.</NothingYet>}
      <Rows>
        {keys?.map(({ id, name, start, createdAt, lastRequest }) => (
          <Row
            key={id}
            title={name || 'API key'}
            detail={`${start}... Created ${when(createdAt)}. ${lastRequest ? `Last used ${when(lastRequest)}.` : 'Never used.'}`}
            action={
              <ConfirmButton
                danger
                label={`Revoke ${name}`}
                title={`Revoke ${name || 'this key'}?`}
                body="Whatever uses this key stops working at once. This cannot be undone."
                onConfirm={async () => {
                  await revokeApiKey(id);
                  setRevoked(name || 'The key');
                  await reload();
                }}
              >
                Revoke
              </ConfirmButton>
            }
          />
        ))}
      </Rows>
    </Panel>
  );
}

function NewKey({ onCreated, onCancel, onFailed }: { onCreated(key: string): void; onCancel(): void; onFailed(): unknown }) {
  const { busy, error, run } = useAction(explain);
  const [missing, setMissing] = useState(false);
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name')).trim();
    setMissing(!name);
    if (name && !(await run(async () => onCreated((await createApiKey(name)).key)))) void onFailed();
  };
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="mb-6 grid max-w-md gap-4">
      <Field ref={(field) => field?.focus()} label="Name" name="name" maxLength={MAX_API_KEY_NAME} autoComplete="off" hint="What will use it, for example Box office till." error={missing ? 'Give the key a name.' : error} />
      <div className="flex items-center gap-6">
        <Button type="submit" size="small" busy={busy}>
          Create key
        </Button>
        <TextButton disabled={busy} onClick={onCancel}>
          Cancel
        </TextButton>
      </div>
    </form>
  );
}
