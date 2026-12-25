'use client';
import { MAX_ORGANIZATION_NAME, PERMISSION } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ConfirmButton } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAccount } from '@/common/hooks/use-account';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { WhoSells } from '@/modules/settings/components/who-sells';
import { left, saved } from '@/modules/settings/helpers/says';
import { leaveOrganization, renameOrganization } from '@/modules/settings/services/settings-api';

export const OrganizationPage = () => {
  const { active, can, reload } = useAccount();
  return (
    <>
      <Panel title="Organization">
        {can(PERMISSION.ORGANIZATION_UPDATE) ? (
          <SettingsForm
            button="Save"
            says={saved("the organization's name")}
            onSave={(values) =>
              renameOrganization(active.id, String(values.get('name')).trim()).then(reload)
            }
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
      <WhoSells mayChange={can(PERMISSION.ORGANIZATION_UPDATE)} />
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
                keep="Stay"
                explain={explainAuth}
                says={left(active.name)}
                onConfirm={() => leaveOrganization(active.id)}
                leave={() => window.location.assign(ROUTE.DASHBOARD)}
              >
                Leave
              </ConfirmButton>
            }
          />
        </Rows>
      </Panel>
    </>
  );
};
