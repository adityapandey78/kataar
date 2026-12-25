'use client';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { MAX_WEBHOOK_URL, WEBHOOK_EVENT, WEBHOOK_EVENTS, type WebhookEvent } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { BUTTON_SIZE, NOTICE_TONE } from '@/common/constants/looks';
import type { Says } from '@/common/helpers/operation';
import { useAction } from '@/common/hooks/use-action';
import { hostOf, readWebhook, type WebhookErrors } from '@/modules/settings/helpers/webhook-words';
import type { WebhookValues } from '@/modules/settings/services/webhooks-api';

const EVENT_CHOICES: Readonly<Record<WebhookEvent, string>> = {
  [WEBHOOK_EVENT.BOOKING_CONFIRMED]: 'A booking is confirmed',
  [WEBHOOK_EVENT.BOOKING_CANCELLED]: 'A booking is cancelled',
};

interface Props {
  button: string;
  says(host: string): Says;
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
export const WebhookForm = ({
  button,
  says,
  values,
  hint,
  focus = false,
  onSave,
  children,
}: Props) => {
  const { busy, error, run } = useAction();
  const [errors, setErrors] = useState<WebhookErrors>({});
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const read = readWebhook(new FormData(event.currentTarget));
    setErrors(read.errors);
    if (Object.keys(read.errors).length === 0) {
      void run(() => onSave(read.values), says(hostOf(read.values.url)));
    }
  };
  return (
    <form noValidate onSubmit={submit} className="mb-6 grid max-w-md gap-5">
      <Field
        ref={(field) => {
          if (focus) {
            field?.focus();
          }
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
            <input
              type="checkbox"
              name="events"
              value={event}
              defaultChecked={values.events.includes(event)}
              className="size-5 accent-ink"
            />
            {EVENT_CHOICES[event]}
          </label>
        ))}
        {errors.events && (
          <p id="events-error" role="alert" className="font-medium text-alert">
            {errors.events}
          </p>
        )}
      </fieldset>
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      <div className="flex items-center gap-6">
        <Button type="submit" size={BUTTON_SIZE.SMALL} busy={busy}>
          {button}
        </Button>
        {children}
      </div>
    </form>
  );
};
