'use client';
import type { SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import type { SettingsFormProps } from '@/modules/settings/types/components';

export const SettingsForm = ({
  buttonLabel,
  messages,
  resetsAfterSave = false,
  onSave,
  children,
}: SettingsFormProps) => {
  const { busy, error, run } = useAction(explainAuth);
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const isSaved = await run(() => onSave(new FormData(form)), messages);
    if (isSaved && resetsAfterSave) {
      form.reset();
    }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="grid max-w-md gap-4 pt-3 pb-5">
      {children}
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      <Button type="submit" busy={busy} className="justify-self-start">
        {buttonLabel}
      </Button>
    </form>
  );
};
