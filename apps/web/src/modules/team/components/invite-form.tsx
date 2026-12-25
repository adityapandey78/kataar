'use client';
import { type SubmitEvent, useState } from 'react';
import { ORG_ROLE, type OrgRole } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Select } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import { Share } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROLES } from '@/common/constants/roles';
import { useAction } from '@/common/hooks/use-action';
import { explainTeam, invited } from '@/modules/team/helpers/says';

interface Props {
  choices: readonly OrgRole[];
  disabled: boolean;
  onInvite(email: string, role: OrgRole): Promise<unknown>;
}

/** Whoever is invited most. */
const USUAL: OrgRole = ORG_ROLE.EVENT_MANAGER;

export const InviteForm = ({ choices, disabled, onInvite }: Props) => {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>(USUAL);
  const { busy, error, run } = useAction((failure) => explainTeam(failure, email));
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(() => onInvite(email, role), invited(email)).then((sent) => {
      if (!sent) {
        return;
      }
      setEmail('');
      setRole(USUAL);
    });
  };
  return (
    <Panel title="Invite someone">
      <form onSubmit={submit} className="grid gap-4 pt-3 pb-5">
        <Field
          label="Email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value.trim())}
          autoComplete="off"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
        />
        <Select
          label="Role"
          value={role}
          options={choices.map((value) => ({
            value,
            label: ROLES[value].name,
            note: ROLES[value].summary,
          }))}
          onChange={(value) => setRole(value as OrgRole)}
        />
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <Button type="submit" busy={busy} disabled={disabled}>
          <Share />
          Send invitation
        </Button>
      </form>
    </Panel>
  );
};
