'use client';
import { Key, Trash } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { BlankRows, NothingYet, Panel, Row, Rows } from '@/common/components/panel';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { PASSKEY_ADDED } from '@/common/helpers/account-messages';
import { explainAuth } from '@/common/helpers/auth-message';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { passkeysQuery } from '@/common/services/passkeys';
import { deviceName } from '@/modules/settings/helpers/device-name';
import { passkeyRemoved } from '@/modules/settings/helpers/settings-messages';
import { addPasskey, deletePasskey } from '@/modules/settings/services/settings-api';
import type { Passkey } from '@/modules/settings/types/services';

export const PasskeysPanel = () => {
  const { data: passkeys, error: loadError, reload } = useApiQuery(passkeysQuery());
  const { busy, error, run } = useAction(explainAuth);
  const add = () =>
    void run(() => addPasskey(deviceName(navigator.userAgent)).finally(reload), PASSKEY_ADDED);
  return (
    <Panel
      title="Passkeys"
      aside={
        <TextButton busy={busy} className="text-ink" onClick={add}>
          <Key />
          Add a passkey
        </TextButton>
      }
    >
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      {(loadError || !passkeys) && (
        <LoadingOrError what="your passkeys" error={loadError} onRetry={reload} isMain>
          <BlankRows rows={2} />
        </LoadingOrError>
      )}
      {passkeys?.length === 0 && (
        <NothingYet title="No passkeys yet">
          With one you log in with your face, finger or screen lock. A fake page cannot steal it.
        </NothingYet>
      )}
      <Rows>
        {passkeys?.map((passkey) => (
          <PasskeyRow key={passkey.id} passkey={passkey} isAdding={busy} onRemoved={reload} />
        ))}
      </Rows>
    </Panel>
  );
};

const PasskeyRow = ({
  passkey: { id, name, createdAt },
  isAdding,
  onRemoved,
}: {
  passkey: Passkey;
  isAdding: boolean;
  onRemoved(): Promise<void>;
}) => {
  const { account } = useAccount();
  const addedAt = formatWhen(new Date(createdAt).toISOString(), account.preferences);
  return (
    <Row
      title={name || 'Passkey'}
      detail={`Added ${addedAt}`}
      action={
        <ConfirmButton
          danger
          icon={<Trash />}
          disabled={isAdding}
          label={`Remove ${name || 'passkey'}`}
          title={`Remove ${name || 'this passkey'}?`}
          body="You can no longer sign in with it. A code by email still works. Delete it on your device too, or it is still offered there."
          explain={explainAuth}
          messages={passkeyRemoved(name ?? '')}
          onConfirm={() => deletePasskey(id).then(onRemoved)}
        >
          Remove
        </ConfirmButton>
      }
    />
  );
};
