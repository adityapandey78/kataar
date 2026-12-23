'use client';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { MAX_WEBHOOK_URL, WEBHOOK_EVENTS, type WebhookEvent } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { useAction } from '@/common/hooks/use-action';
import { readWebhook, type WebhookErrors } from '@/modules/settings/helpers/webhook-words';
import type { WebhookValues } from '@/modules/settings/services/webhooks-api';

const EVENT_CHOICES: Readonly<Record<WebhookEvent, string>> = { 'booking.confirmed': 'A booking is confirmed', 'booking.cancelled': 'A booking is cancelled' };

interface Props {
  button: string;
  /** What to say once it worked. */
  done?: string;
  values: WebhookValues;
  /** About the address. */
  hint?: string;
  /** Takes the keyboard: the form was just asked for. */
  focus?: boolean;
  onSave(values: WebhookValues): Promise<unknown>;
  /** Stands beside the button. */
  children?: ReactNode;
}

/** Where to send, and about what. */
export function WebhookForm({ button, done, values, hint, focus = false, onSave, children }: Props) {
  const { busy, error, run } = useAction();
  const [errors, setErrors] = useState<WebhookErrors>({});
  const [saved, setSaved] = useState(false);
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const read = readWebhook(new FormData(event.currentTarget));
    setErrors(read.errors);
    if (Object.keys(read.errors).length === 0) setSaved(await run(() => onSave(read.values)));
  };
  return (
    <form noValidate onSubmit={(event) => void submit(event)} onChange={() => setSaved(false)} className="mb-6 grid max-w-md gap-5">
      <Field
        ref={(field) => {
          if (focus) field?.focus();
        }}
        label="Address"
        hint={hint}
        name="url"
        type="url"
        inputMode="url"
        placeholder="https://"
        autoComplete="off"
        maxLength={MAX_WEBHOOK_URL}
        defaultValue={values.url}
        error={errors.url}
      />
      <fieldset aria-describedby={errors.events ? 'events-error' : undefined}>
        <legend className="mb-1 font-semibold">Tell it about</legend>
        {WEBHOOK_EVENTS.map((event) => (
          <label key={event} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="events" value={event} defaultChecked={values.events.includes(event)} className="size-5 accent-ink" />
            {EVENT_CHOICES[event]}
          </label>
        ))}
        {errors.events && (
          <p id="events-error" role="alert" className="font-medium text-alert">
            {errors.events}
          </p>
        )}
      </fieldset>
      {error && <Notice error>{error}</Notice>}
      <div className="flex items-center gap-6">
        <Button type="submit" size="small" busy={busy}>
          {button}
        </Button>
        {children}
        <output>{saved && done}</output>
      </div>
    </form>
  );
}
