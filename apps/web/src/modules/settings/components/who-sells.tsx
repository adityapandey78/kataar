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
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { Waiting } from '@/common/components/waiting';
import { useAnswer } from '@/common/hooks/use-answer';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { saved } from '@/modules/settings/helpers/says';
import {
  organizerProfileQuestion,
  saveOrganizerProfile,
} from '@/modules/settings/services/settings-api';

const textOf = (values: FormData, field: keyof OrganizerProfile) =>
  String(values.get(field)).trim();

const inCapitals = ({ currentTarget }: FormEvent<HTMLInputElement>) => {
  currentTarget.value = currentTarget.value.toUpperCase();
};

/** Whom buyers have a contract with. Indian law wants it said before they pay. */
export const WhoSells = ({ mayChange }: { mayChange: boolean }) => {
  const { data, error, reload } = useAnswer(organizerProfileQuestion, { fresh: true });
  return (
    <Panel title="Who sells">
      {data ? (
        <Loaded profile={data.profile} mayChange={mayChange} onSaved={reload} />
      ) : (
        <Waiting what="who sells" error={error} onRetry={reload}>
          <RowsBlank rows={3} />
        </Waiting>
      )}
    </Panel>
  );
};

const Loaded = ({
  profile,
  mayChange,
  onSaved,
}: {
  profile: OrganizerProfile | null;
  mayChange: boolean;
  onSaved(): Promise<void>;
}) => {
  if (!mayChange) {
    if (!profile) {
      return <NothingYet title="Nothing yet">Its owner or an admin can fill this in.</NothingYet>;
    }
    return (
      <Rows>
        <Row title={profile.legalName} detail={profile.address} />
        <Row
          title={profile.email}
          detail={[profile.phone, profile.gstin && `GSTIN ${profile.gstin}`]
            .filter(Boolean)
            .join('. ')}
        />
      </Rows>
    );
  }
  const save = (values: FormData) =>
    saveOrganizerProfile({
      legalName: textOf(values, 'legalName'),
      address: textOf(values, 'address'),
      email: textOf(values, 'email'),
      phone: textOf(values, 'phone') || null,
      gstin: textOf(values, 'gstin') || null,
    }).then(onSaved);
  return (
    <>
      <p className="max-w-xl text-mute">
        Buyers read this at the foot of each of your events, so that they know whom they buy from.
      </p>
      <SettingsForm button="Save who sells" says={saved('who sells')} onSave={save}>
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
          onInput={inCapitals}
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
