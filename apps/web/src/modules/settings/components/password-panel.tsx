'use client';
import { MIN_PASSWORD_LENGTH } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Panel } from '@/common/components/panel';
import { useAccount } from '@/common/hooks/use-account';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { PASSWORD_CHANGED, passwordLinkSent } from '@/modules/settings/helpers/settings-messages';
import { changePassword, mailPasswordLink } from '@/modules/settings/services/settings-api';

export const PasswordPanel = ({ onChanged }: { onChanged(): Promise<void> }) => {
  const { account } = useAccount();
  if (!account.hasPassword) {
    return (
      <Panel title="Password">
        <p className="pt-3 text-mute">
          You sign in without one. To add a password, open the link we email you.
        </p>
        <SettingsForm
          buttonLabel="Email me a link"
          messages={passwordLinkSent(account.user.email)}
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
        buttonLabel="Change password"
        messages={PASSWORD_CHANGED}
        resetsAfterSave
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
