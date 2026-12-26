import { type Ref, type SubmitEvent, useRef, useState } from 'react';
import { MAX_ORGANIZATION_NAME, MAX_PERSON_NAME, suggestStoreSlug } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { BUTTON_TONE } from '@/common/constants/looks';
import { readField } from '@/modules/auth/helpers/read-field';
import { explainSlugProblem } from '@/modules/auth/helpers/slug-problem';
import type { NewStore } from '@/modules/auth/types/components';

export const StoreForm = ({
  needsOwnerName,
  busy,
  onSubmit,
}: {
  /** Someone who logged in with a code before signing up has not told us yet. */
  needsOwnerName: boolean;
  busy: boolean;
  onSubmit(store: NewStore): void;
}) => {
  const [name, setName] = useState('');
  const [chosenSlug, setChosenSlug] = useState<string | null>(null);
  const [isSlugMissing, setIsSlugMissing] = useState(false);
  const slugRef = useRef<HTMLInputElement>(null);
  const slug = chosenSlug ?? suggestStoreSlug(name);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Not every name gives one: an address has Latin letters only
    setIsSlugMissing(!slug);
    if (!slug) {
      slugRef.current?.focus();
      return;
    }
    const ownerName = needsOwnerName ? readField(event.currentTarget, 'person').trim() : null;
    onSubmit({ name: name.trim(), slug, ownerName });
  };
  return (
    <form onSubmit={handleSubmit} className="grid gap-5">
      {needsOwnerName && (
        <Field
          label="Your name"
          name="person"
          required
          pattern=".*\S.*"
          maxLength={MAX_PERSON_NAME}
          autoComplete="name"
        />
      )}
      <Field
        label="Organization name"
        name="name"
        required
        pattern=".*\S.*"
        maxLength={MAX_ORGANIZATION_NAME}
        value={name}
        onChange={(event) => setName(event.target.value)}
        autoComplete="organization"
        hint="Buyers see this on your store and their tickets."
      />
      <StoreAddressField
        ref={slugRef}
        slug={slug}
        isMissing={isSlugMissing}
        onChange={setChosenSlug}
      />
      <Button
        type="submit"
        tone={BUTTON_TONE.PRIMARY}
        busy={busy}
        disabled={explainSlugProblem(slug, false) !== null}
      >
        Open the store
      </Button>
    </form>
  );
};

const StoreAddressField = ({
  ref,
  slug,
  isMissing,
  onChange,
}: {
  ref: Ref<HTMLInputElement>;
  slug: string;
  isMissing: boolean;
  onChange(slug: string): void;
}) => (
  <Field
    ref={ref}
    label="Store address"
    name="slug"
    aria-required
    value={slug}
    onChange={(event) => onChange(event.target.value.toLowerCase())}
    autoComplete="off"
    autoCapitalize="none"
    spellCheck={false}
    hint={`${window.location.host}/${slug || '...'} You cannot change it later.`}
    error={explainSlugProblem(slug, isMissing)}
  />
);
