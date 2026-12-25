'use client';
import { MIN_PASSWORD_LENGTH } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Key, Trash } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { PASSKEY_ADDED } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import type { Says } from '@/common/helpers/operation';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { passkeysQuestion } from '@/common/services/passkeys';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { deviceName } from '@/modules/settings/helpers/device-name';
import {
  deviceLoggedOut,
  OTHERS_LOGGED_OUT,
  passkeyRemoved,
  PASSWORD_CHANGED,
  passwordLinkSent,
} from '@/modules/settings/helpers/says';
import {
  addPasskey,
  changePassword,
  deletePasskey,
  endOtherSessions,
  endSession,
  mailPasswordLink,
  sessionsQuestion,
} from '@/modules/settings/services/settings-api';

export const SecurityPage = () => {
  // They are as good as passwords, so they are not kept for longer than they are shown
  const devices = useAnswer(sessionsQuestion, { fresh: true });
  return (
    <>
      <Password onChanged={devices.reload} />
      <Passkeys />
      <Devices {...devices} />
    </>
  );
};

const Password = ({ onChanged }: { onChanged(): Promise<void> }) => {
  const { account } = useAccount();
  if (!account.hasPassword) {
    return (
      <Panel title="Password">
        <p className="pt-3 text-mute">
          You sign in without one. To add a password, open the link we email you.
        </p>
        <SettingsForm
          button="Email me a link"
          says={passwordLinkSent(account.user.email)}
          onSave={() => mailPasswordLink(account.user.email)}
        >
          {null}
        </SettingsForm>
      </Panel>
    );
  }
  return (
    <Panel title="Password">
      <SettingsForm
        button="Change password"
        says={PASSWORD_CHANGED}
        clear
        onSave={(values) =>
          changePassword(String(values.get('current')), String(values.get('new'))).then(onChanged)
        }
      >
        {/* Tells password managers whose password this is */}
        <input type="email" autoComplete="username" value={account.user.email} readOnly hidden />
        <Field
          label="Current password"
          name="current"
          type="password"
          required
          autoComplete="current-password"
        />
        <Field
          label="New password"
          name="new"
          type="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        />
      </SettingsForm>
    </Panel>
  );
};

const Passkeys = () => {
  const { account } = useAccount();
  const { data: passkeys, error: loadError, reload } = useAnswer(passkeysQuestion());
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
        <Waiting what="your passkeys" error={loadError} onRetry={reload} lead>
          <RowsBlank rows={2} />
        </Waiting>
      )}
      {passkeys?.length === 0 && (
        <NothingYet title="No passkeys yet">
          With one you log in with your face, finger or screen lock. A fake page cannot steal it.
        </NothingYet>
      )}
      <Rows>
        {passkeys?.map(({ id, name, createdAt }) => (
          <Row
            key={id}
            title={name || 'Passkey'}
            detail={`Added ${formatWhen(new Date(createdAt).toISOString(), account.preferences)}`}
            action={
              <ConfirmButton
                danger
                icon={<Trash />}
                disabled={busy}
                label={`Remove ${name || 'passkey'}`}
                title={`Remove ${name || 'this passkey'}?`}
                body="You can no longer sign in with it. A code by email still works. Delete it on your device too, or it is still offered there."
                explain={explainAuth}
                says={passkeyRemoved(name ?? '')}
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
};

const Devices = ({
  data: sessions,
  error: loadError,
  reload,
}: ReturnType<typeof useAnswer<Awaited<ReturnType<typeof sessionsQuestion.ask>>>>) => {
  const { account } = useAccount();
  const { busy, pressed, error, run } = useAction(explainAuth);
  /** Busy until the new list is there, so nobody acts on the old one. */
  const end = (action: () => Promise<unknown>, says: Says, button?: string) =>
    void run(() => action().finally(reload), says, { button });
  return (
    <Panel
      title="Signed in on"
      aside={
        sessions &&
        sessions.length > 1 && (
          <TextButton
            busy={busy && !pressed}
            disabled={busy}
            className="text-ink"
            onClick={() => end(endOtherSessions, OTHERS_LOGGED_OUT)}
          >
            Log out the others
          </TextButton>
        )
      }
    >
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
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
            detail={
              current ? 'This device' : `Last seen ${formatWhen(updatedAt, account.preferences)}`
            }
            action={
              !current && (
                <TextButton
                  busy={busy && pressed === token}
                  disabled={busy}
                  aria-label={`Log out ${deviceName(userAgent)}`}
                  onClick={() =>
                    end(() => endSession(token), deviceLoggedOut(deviceName(userAgent)), token)
                  }
                >
                  Log out
                </TextButton>
              )
            }
          />
        ))}
      </Rows>
    </Panel>
  );
};
