'use client';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';

interface Props {
  button: string;
  /** What to say once it worked. */
  done: string;
  /** Empties the fields afterwards: for passwords. */
  clear?: boolean;
  /** What is chosen outside the form's own fields. Once it changes, it is no longer saved. */
  choices?: unknown;
  onSave(values: FormData): Promise<unknown>;
  children: ReactNode;
}

/** A panel's fields with one button, saying whether they were saved. */
export function SettingsForm({ button, done, clear = false, choices, onSave, children }: Props) {
  const { busy, error, run } = useAction(explainAuth);
  const [saved, setSaved] = useState(false);
  const [savedChoices, setSavedChoices] = useState<unknown>();
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setSaved(false);
    void run(() => onSave(new FormData(form))).then((worked) => {
      setSaved(worked);
      setSavedChoices(choices);
      if (worked && clear) form.reset();
    });
  };
  return (
    <form onSubmit={submit} onChange={() => setSaved(false)} className="grid max-w-md gap-4 pt-3 pb-5">
      {children}
      {error && <Notice error>{error}</Notice>}
      <div className="flex items-center gap-4">
        <Button type="submit" busy={busy}>
          {button}
        </Button>
        <output>{saved && savedChoices === choices && done}</output>
      </div>
    </form>
  );
}
