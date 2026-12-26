'use client';
import { type SubmitEvent, useState } from 'react';
import { MAX_API_KEY_NAME } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { keyCreated } from '@/modules/settings/helpers/settings-messages';
import { createApiKey } from '@/modules/settings/services/developers-api';

export const NewApiKeyForm = ({
  onCreated,
  onCancel,
  onFailed,
}: {
  onCreated(secret: string): void;
  onCancel(): void;
  onFailed(): unknown;
}) => {
  const { busy, error, run } = useAction();
  const [isNameMissing, setIsNameMissing] = useState(false);
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name')).trim();
    setIsNameMissing(!name);
    if (!name) {
      return;
    }
    const isCreated = await run(
      async () => onCreated((await createApiKey(name)).key),
      keyCreated(name),
    );
    if (!isCreated) {
      void onFailed();
    }
  };
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="mb-6 grid max-w-md gap-4">
      <Field
        ref={(field) => field?.focus()}
        label="Name"
        name="name"
        maxLength={MAX_API_KEY_NAME}
        autoComplete="off"
        hint="What will use it, for example Box office till."
        error={isNameMissing ? 'Give the key a name.' : error}
      />
      <div className="flex items-center gap-6">
        <Button type="submit" size={BUTTON_SIZE.SMALL} busy={busy}>
          Create key
        </Button>
        <TextButton disabled={busy} onClick={onCancel}>
          Cancel
        </TextButton>
      </div>
    </form>
  );
};
