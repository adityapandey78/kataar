'use client';
import { useState } from 'react';
import type { OrgRole } from '@kataar/shared';
import { Select } from '@/common/components/controls';
import { Trash } from '@/common/components/icons';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { explainTeam, memberRemoved } from '@/modules/team/helpers/says';
import type { MemberActionsProps } from '@/modules/team/types/components';

export const MemberActions = ({
  name,
  organization,
  role,
  self,
  choices,
  busy,
  changing,
  onRole,
  onRemove,
}: MemberActionsProps) => {
  // Chosen, then applied: with arrow keys some browsers choose every role on the way to the right one.
  const [chosen, setChosen] = useState(role);
  if (self) {
    return <span className="text-mute">{ROLES[role].name}, you</span>;
  }
  if (!choices.includes(role)) {
    return <span className="text-mute">{ROLES[role].name}</span>;
  }
  return (
    <>
      <div className="w-44">
        <Select
          hideLabel
          label={`Role of ${name}`}
          value={chosen}
          disabled={busy}
          options={choices.map((value) => ({ value, label: ROLES[value].name }))}
          onChange={(value) => setChosen(value as OrgRole)}
        />
      </div>
      {chosen === role ? (
        <ConfirmButton
          danger
          icon={<Trash />}
          disabled={busy}
          label={`Remove ${name}`}
          title={`Remove ${name}?`}
          body={`They lose access to ${organization} at once. You can invite them again.`}
          explain={explainTeam}
          says={memberRemoved(name, organization)}
          onConfirm={onRemove}
        >
          Remove
        </ConfirmButton>
      ) : (
        <TextButton
          busy={changing}
          disabled={busy}
          aria-label={`Change the role of ${name}`}
          onClick={() => onRole(chosen)}
        >
          Change role
        </TextButton>
      )}
    </>
  );
};
