'use client';
import { MAX_PERSON_NAME } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Panel } from '@/common/components/panel';
import { useAccount } from '@/common/hooks/use-account';
import { renameUser } from '@/common/services/account';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { saveMessages } from '@/modules/settings/helpers/settings-messages';

export const ProfilePage = () => {
  const { account, reload } = useAccount();
  return (
    <Panel title="You">
      <SettingsForm
        buttonLabel="Save"
        messages={saveMessages('your name')}
        onSave={(values) => renameUser(String(values.get('name')).trim()).then(reload)}
      >
        <Field
          label="Name"
          name="name"
          required
          pattern=".*\S.*"
          maxLength={MAX_PERSON_NAME}
          defaultValue={account.user.name}
          autoComplete="name"
          hint="Your team sees this, and it is on the invitations you send."
        />
        <Field
          label="Email"
          type="email"
          value={account.user.email}
          readOnly
          hint="You sign in with this address. It cannot be changed yet."
        />
      </SettingsForm>
    </Panel>
  );
};
