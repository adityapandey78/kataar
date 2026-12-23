'use client';
import { type SubmitEvent, useState } from 'react';
import type { OrgRole } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Panel } from '@/common/components/panel';
import { Select } from '@/common/components/select';
import { ROLES } from '@/common/constants/roles';

interface Props {
  choices: readonly OrgRole[];
  busy: boolean;
  /** True when it was sent. */
  onInvite(email: string, role: OrgRole): Promise<boolean>;
}

/** Whoever is invited most. */
const USUAL: OrgRole = 'event_manager';

export function InviteForm({ choices, busy, onInvite }: Props) {
  const [role, setRole] = useState<OrgRole>(USUAL);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    void onInvite(String(values.get('email')).trim(), role).then((sent) => {
      if (!sent) return;
      form.reset();
      setRole(USUAL);
    });
  };
  return (
    <Panel title="Invite someone">
      <form onSubmit={submit} className="grid gap-4 pt-3 pb-5">
        <Field label="Email" name="email" type="email" required autoComplete="off" inputMode="email" autoCapitalize="none" spellCheck={false} />
        <Select label="Role" value={role} options={choices.map((value) => ({ value, label: ROLES[value].name, note: ROLES[value].summary }))} onChange={(value) => setRole(value as OrgRole)} />
        <Button type="submit" busy={busy}>
          Send invitation
        </Button>
      </form>
    </Panel>
  );
}
