'use client';
import { MAX_ORGANIZATION_NAME, PERMISSION } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ConfirmButton } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAccount } from '@/common/hooks/use-account';
import { OrganizerProfilePanel } from '@/modules/settings/components/organizer-profile-panel';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { leaveMessages, saveMessages } from '@/modules/settings/helpers/settings-messages';
import { leaveOrganization, renameOrganization } from '@/modules/settings/services/settings-api';

export const OrganizationPage = () => {
  const canChange = useAccount().can(PERMISSION.ORGANIZATION_UPDATE);
  return (
    <>
      <NamePanel canChange={canChange} />
      <OrganizerProfilePanel canChange={canChange} />
      <LeavePanel />
    </>
  );
};

const NamePanel = ({ canChange }: { canChange: boolean }) => {
  const { active, reload } = useAccount();
  const rename = (values: FormData) =>
    renameOrganization(active.id, String(values.get('name')).trim()).then(reload);
  return (
    <Panel title="Organization">
      {canChange ? (
        <SettingsForm
          buttonLabel="Save"
          messages={saveMessages("the organization's name")}
          onSave={rename}
        >
          <Field
            label="Name"
            name="name"
            required
            pattern=".*\S.*"
            maxLength={MAX_ORGANIZATION_NAME}
            defaultValue={active.name}
            autoComplete="off"
            hint="Buyers see this on your store and their tickets."
          />
          <Field
            label="Store address"
            value={`/${active.slug}`}
            readOnly
            hint="This cannot change, because buyers already have links to it."
          />
        </SettingsForm>
      ) : (
        <Rows>
          <Row title={active.name} detail={`/${active.slug}`} />
        </Rows>
      )}
    </Panel>
  );
};

const LeavePanel = () => {
  const { active } = useAccount();
  return (
    <Panel title="Leave">
      <Rows>
        <Row
          title={`Stop working with ${active.name}`}
          detail="You lose access at once. Someone has to invite you to come back."
          action={
            <ConfirmButton
              danger
              label={`Leave ${active.name}`}
              title={`Leave ${active.name}?`}
              body="You lose access at once. Only its owner or an admin can invite you back."
              cancelLabel="Stay"
              explain={explainAuth}
              messages={leaveMessages(active.name)}
              onConfirm={() => leaveOrganization(active.id)}
              navigate={() => window.location.assign(ROUTE.DASHBOARD)}
            >
              Leave
            </ConfirmButton>
          }
        />
      </Rows>
    </Panel>
  );
};
