'use client';
import type { FormEvent } from 'react';
import {
  GSTIN_PATTERN,
  MAX_ADDRESS,
  MAX_LEGAL_NAME,
  MAX_PHONE,
  type OrganizerProfile,
  PHONE_PATTERN,
} from '@kataar/shared';
import { Field, TextArea } from '@/common/components/field';
import { NothingYet, Panel, Row, Rows, BlankRows } from '@/common/components/panel';
import { LoadingOrError } from '@/common/components/waiting';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { saveMessages } from '@/modules/settings/helpers/settings-messages';
import {
  organizerProfileQuery,
  saveOrganizerProfile,
} from '@/modules/settings/services/settings-api';

/** Whom buyers have a contract with. Indian law wants it said before they pay. */
export const OrganizerProfilePanel = ({ canChange }: { canChange: boolean }) => {
  const { data, error, reload } = useApiQuery(organizerProfileQuery, { skipCache: true });
  return (
    <Panel title="Who sells">
      {!data && (
        <LoadingOrError what="who sells" error={error} onRetry={reload}>
          <BlankRows rows={3} />
        </LoadingOrError>
      )}
      {data && canChange && <ProfileForm profile={data.profile} onSaved={reload} />}
      {data && !canChange && <ProfileDetails profile={data.profile} />}
    </Panel>
  );
};

const ProfileDetails = ({ profile }: { profile: OrganizerProfile | null }) => {
  if (!profile) {
    return <NothingYet title="Nothing yet">Its owner or an admin can fill this in.</NothingYet>;
  }
  const { legalName, address, email, phone, gstin } = profile;
  return (
    <Rows>
      <Row title={legalName} detail={address} />
      <Row title={email} detail={[phone, gstin && `GSTIN ${gstin}`].filter(Boolean).join('. ')} />
    </Rows>
  );
};

const ProfileForm = ({
  profile,
  onSaved,
}: {
  profile: OrganizerProfile | null;
  onSaved(): Promise<void>;
}) => {
  const save = (values: FormData) => saveOrganizerProfile(readProfile(values)).then(onSaved);
  return (
    <>
      <p className="max-w-xl text-mute">
        Buyers read this at the foot of each of your events, so that they know whom they buy from.
      </p>
      <SettingsForm buttonLabel="Save who sells" messages={saveMessages('who sells')} onSave={save}>
        <Field
          label="Legal name"
          name="legalName"
          required
          pattern=".*\S.*"
          maxLength={MAX_LEGAL_NAME}
          defaultValue={profile?.legalName}
          autoComplete="organization"
          hint="Of the company, or of the person who sells."
        />
        <TextArea
          label="Address"
          name="address"
          required
          rows={3}
          maxLength={MAX_ADDRESS}
          defaultValue={profile?.address}
          autoComplete="street-address"
        />
        <Field
          label="Email for buyers"
          name="email"
          type="email"
          required
          maxLength={254}
          defaultValue={profile?.email}
          autoComplete="email"
        />
        <Field
          label="Phone, optional"
          name="phone"
          type="tel"
          pattern={PHONE_PATTERN.source}
          title="Use at least eight digits, as in +91 98765 43210."
          maxLength={MAX_PHONE}
          defaultValue={profile?.phone ?? ''}
          autoComplete="tel"
        />
        <Field
          label="GSTIN, optional"
          name="gstin"
          pattern={GSTIN_PATTERN.source}
          onInput={toUpperCase}
          title="It has fifteen characters, as in 29ABCDE1234F1Z5."
          maxLength={15}
          defaultValue={profile?.gstin ?? ''}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
      </SettingsForm>
    </>
  );
};

const readProfile = (values: FormData): OrganizerProfile => {
  const text = (field: keyof OrganizerProfile) => String(values.get(field)).trim();
  return {
    legalName: text('legalName'),
    address: text('address'),
    email: text('email'),
    phone: text('phone') || null,
    gstin: text('gstin') || null,
  };
};

const toUpperCase = ({ currentTarget }: FormEvent<HTMLInputElement>) => {
  currentTarget.value = currentTarget.value.toUpperCase();
};
