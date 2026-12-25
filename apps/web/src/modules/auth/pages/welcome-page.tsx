'use client';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import {
  MAX_ORGANIZATION_NAME,
  MAX_PERSON_NAME,
  storeSlugProblem,
  suggestStoreSlug,
} from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { TextLink } from '@/common/components/text-link';
import { Waiting } from '@/common/components/waiting';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { accountQuestion, rename } from '@/common/services/account';
import { Entrance } from '@/modules/auth/components/entrance';
import { storeOpened } from '@/modules/auth/helpers/says';
import { createOrganization } from '@/modules/auth/services/auth-api';

const TITLE = 'Name your store';
const PROGRESS = 0.85;

/** Creates an organization: the last step of signing up, and how someone adds a second one. */
export const WelcomePage = () => {
  const { data: account, error: accountError, reload } = useAnswer(accountQuestion);
  const { busy, error, run } = useAction(explainAuth);
  const [name, setName] = useState('');
  // Follows the name until someone types an address of their own.
  const [chosenSlug, setChosenSlug] = useState<string | null>(null);
  const slug = chosenSlug ?? suggestStoreSlug(name);
  const slugField = useRef<HTMLInputElement>(null);
  const [slugMissing, setSlugMissing] = useState(false);

  const signedOut = account === null;
  useEffect(() => {
    if (signedOut) {
      window.location.replace(loginPath(ROUTE.DASHBOARD));
    }
  }, [signedOut]);
  if (!account) {
    return (
      <Entrance title={accountError && TITLE} progress={PROGRESS}>
        <Waiting what="your account" error={accountError} onRetry={reload} />
      </Entrance>
    );
  }

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Not every name gives one: an address has Latin letters only
    setSlugMissing(!slug);
    if (!slug) {
      return slugField.current?.focus();
    }
    const person = new FormData(event.currentTarget).get('person');
    void run(
      async () => {
        if (person) {
          await rename(String(person).trim());
        }
        await createOrganization(name.trim(), slug);
      },
      storeOpened(name.trim()),
      { leave: () => window.location.assign(ROUTE.DASHBOARD) },
    );
  };
  const first = account.organizations.length === 0;
  return (
    <Entrance
      title={TITLE}
      progress={PROGRESS}
      error={error}
      footer={first ? <ForBuyers /> : <TextLink href={ROUTE.DASHBOARD}>Back</TextLink>}
    >
      <form onSubmit={submit} className="grid gap-5">
        {/* Someone who logged in with a code before signing up has not told us yet */}
        {!account.user.name && (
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
        <Field
          ref={slugField}
          label="Store address"
          name="slug"
          aria-required
          value={slug}
          onChange={(event) => setChosenSlug(event.target.value.toLowerCase())}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint={`${window.location.host}/${slug || '...'} You cannot change it later.`}
          error={slugProblem(slug, slugMissing)}
        />
        <Button
          type="submit"
          tone={BUTTON_TONE.PRIMARY}
          busy={busy}
          disabled={slugProblem(slug, false) !== null}
        >
          Open the store
        </Button>
      </form>
    </Entrance>
  );
};

/** A buyer who came in by the stage door is asked to name a store. This is the way out. */
const ForBuyers = () => (
  <>
    Not here to sell? <TextLink href="/">Go back</TextLink>
  </>
);

const SLUG_PROBLEMS = {
  none: null,
  invalid: 'Use 3 to 40 letters, digits and dashes.',
  reserved: 'We keep that word for Kataar. Try another.',
} as const;

/** An empty field is no mistake until somebody goes on without it. */
const slugProblem = (slug: string, missed: boolean): string | null => {
  if (slug) {
    return SLUG_PROBLEMS[storeSlugProblem(slug) ?? 'none'];
  }
  return missed ? 'Type an address for your store.' : null;
};
