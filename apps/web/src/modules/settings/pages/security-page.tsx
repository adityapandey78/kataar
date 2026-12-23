'use client';
import { MIN_PASSWORD_LENGTH } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { explainAuth } from '@/common/helpers/auth-message';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { deviceName } from '@/modules/settings/helpers/device-name';
import { addPasskey, changePassword, deletePasskey, endOtherSessions, endSession, fetchPasskeys, fetchSessions, mailPasswordLink } from '@/modules/settings/services/settings-api';

export function SecurityPage() {
  const devices = useLoaded(fetchSessions);
  return (
    <>
      <Password onChanged={devices.reload} />
      <Passkeys />
      <Devices {...devices} />
    </>
  );
}

function Password({ onChanged }: { onChanged(): Promise<void> }) {
  const { account } = useAccount();
  if (!account.hasPassword) {
    return (
      <Panel title="Password">
        <p className="pt-3 text-mute">You sign in without one. To add a password, open the link we email you.</p>
        <SettingsForm button="Email me a link" done="Sent" onSave={() => mailPasswordLink(account.user.email)}>
          {null}
        </SettingsForm>
      </Panel>
    );
  }
  return (
    <Panel title="Password">
      <SettingsForm
        button="Change password"
        done="Changed. Your other devices are signed out."
        clear
        onSave={(values) => changePassword(String(values.get('current')), String(values.get('new'))).then(onChanged)}
      >
        {/* Tells password managers whose password this is */}
        <input type="email" autoComplete="username" value={account.user.email} readOnly hidden />
        <Field label="Current password" name="current" type="password" required autoComplete="current-password" />
        <Field label="New password" name="new" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`} />
      </SettingsForm>
    </Panel>
  );
}

function Passkeys() {
  const { account } = useAccount();
  const { data: passkeys, error: loadError, reload } = useLoaded(fetchPasskeys);
  const { busy, error, run } = useAction(explainAuth);
  const change = (action: () => Promise<unknown>) => void run(action).then(reload);
  return (
    <Panel
      title="Passkeys"
      aside={
        <TextButton disabled={busy} className="text-ink" onClick={() => change(() => addPasskey(deviceName(navigator.userAgent)))}>
          Add a passkey
        </TextButton>
      }
    >
      {error && <Notice error>{error}</Notice>}
      {(loadError || !passkeys) && (
        <Waiting what="your passkeys" error={loadError} onRetry={reload} lead>
          <RowsBlank rows={2} />
        </Waiting>
      )}
      {passkeys?.length === 0 && <NothingYet title="No passkeys yet">With one you log in with your face, finger or screen lock. A fake page cannot steal it.</NothingYet>}
      <Rows>
        {passkeys?.map(({ id, name, createdAt }) => (
          <Row
            key={id}
            title={name || 'Passkey'}
            detail={`Added ${formatWhen(new Date(createdAt).toISOString(), account.preferences)}`}
            action={
              <ConfirmButton
                danger
                disabled={busy}
                label={`Remove ${name || 'passkey'}`}
                title={`Remove ${name || 'this passkey'}?`}
                body="You can no longer sign in with it. A code by email still works."
                explain={explainAuth}
                onConfirm={() => deletePasskey(id).then(reload)}
              >
                Remove
              </ConfirmButton>
            }
          />
        ))}
      </Rows>
    </Panel>
  );
}

function Devices({ data: sessions, error: loadError, reload }: ReturnType<typeof useLoaded<Awaited<ReturnType<typeof fetchSessions>>>>) {
  const { account } = useAccount();
  const { busy, error, run } = useAction(explainAuth);
  const change = (action: () => Promise<unknown>) => void run(action).then(reload);
  return (
    <Panel
      title="Signed in on"
      aside={
        sessions &&
        sessions.length > 1 && (
          <TextButton disabled={busy} className="text-ink" onClick={() => change(endOtherSessions)}>
            Log out the others
          </TextButton>
        )
      }
    >
      {error && <Notice error>{error}</Notice>}
      {(loadError || !sessions) && (
        <Waiting what="your devices" error={loadError} onRetry={reload}>
          <RowsBlank rows={2} />
        </Waiting>
      )}
      <Rows>
        {sessions?.map(({ token, userAgent, updatedAt, current }) => (
          <Row
            key={token}
            title={deviceName(userAgent)}
            detail={current ? 'This device' : `Last seen ${formatWhen(updatedAt, account.preferences)}`}
            action={
              !current && (
                <TextButton disabled={busy} aria-label={`Log out ${deviceName(userAgent)}`} onClick={() => change(() => endSession(token))}>
                  Log out
                </TextButton>
              )
            }
          />
        ))}
      </Rows>
    </Panel>
  );
}
