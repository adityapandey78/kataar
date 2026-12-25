'use client';
import type { ReactNode, SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { explainAuth } from '@/common/helpers/auth-message';
import type { Says } from '@/common/helpers/operation';
import { useAction } from '@/common/hooks/use-action';

interface Props {
  button: string;
  says: Says;
  /** Empties the fields afterwards: for passwords. */
  clear?: boolean;
  onSave(values: FormData): Promise<unknown>;
  children: ReactNode;
}

/** A panel's fields with one button. */
export const SettingsForm = ({ button, says, clear = false, onSave, children }: Props) => {
  const { busy, error, run } = useAction(explainAuth);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    void run(() => onSave(new FormData(form)), says).then(
      (worked) => worked && clear && form.reset(),
    );
  };
  return (
    <form onSubmit={submit} className="grid max-w-md gap-4 pt-3 pb-5">
      {children}
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      <Button type="submit" busy={busy} className="justify-self-start">
        {button}
      </Button>
    </form>
  );
};
